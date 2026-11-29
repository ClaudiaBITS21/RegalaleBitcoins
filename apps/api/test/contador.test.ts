import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { getNetwork } from '@regalale/core';
import type { AddressStats, ArsPriceClient, ChainClient, PriceClient } from '../src/chain.ts';
import { counterTotals, milestone, updateCounter } from '../src/contador.ts';
import { createApp } from '../src/app.ts';
import { connect, migrate, type Sql } from '../src/db.ts';
import { insertGift } from '../src/gifts.ts';
import { mailHash, seal } from '../src/secreto.ts';

const DB = process.env.DATABASE_URL_TEST ?? 'postgres://regalale:regalale@127.0.0.1:5432/regalale_test';
const signet = getNetwork('signet');

/** Lo recibido por dirección (confirmado y en la mempool). */
const received = new Map<string, { confirmed: bigint; mempool: bigint }>();
const chain = {
  async addressStats(address: string): Promise<AddressStats> {
    const r = received.get(address) ?? { confirmed: 0n, mempool: 0n };
    return { confirmedFunded: r.confirmed, confirmedSpent: 0n, mempoolFunded: r.mempool, mempoolSpent: 0n, txCount: 1 };
  },
} as unknown as ChainClient;
const price: PriceClient = { btcUsd: async () => 100_000 };
// 1 BTC = 100.000.000 de pesos: 1 peso = 1 sat.
const arsPrice: ArsPriceClient = { btcArs: async () => ({ price: 100_000_000, source: 'test' }) } as unknown as ArsPriceClient;

let sql: Sql;
const run = () => updateCounter({ sql, chain, price, arsPrice, network: 'signet' });
const total = async () => {
  const t = await counterTotals(sql, 'signet');
  return { regalos: t.regalos, aportes: t.aportes, transferencias: t.transferencias };
};
const addr = (n: number) => `tb1q${String(n).padStart(38, '0')}`;

describe('Contador de regalos realizados', () => {
  before(async () => {
    sql = connect(DB);
    await migrate(sql);
  });
  after(async () => {
    await sql.end();
  });
  beforeEach(async () => {
    received.clear();
    await sql`delete from contador`;
    await sql`delete from transferencias`;
    await sql`delete from aportes`;
    await sql`delete from listas`;
    await sql`delete from difusiones`;
    await sql`delete from regalos`;
  });

  it('hitos sobre el 21 (1-2-5), con piso de publicación en 1,05 millones', () => {
    assert.equal(milestone(0n), null);
    assert.equal(milestone(1_049_999n), null);
    assert.equal(milestone(1_050_000n), 1_050_000n);
    assert.equal(milestone(2_099_999n), 1_050_000n);
    assert.equal(milestone(2_100_000n), 2_100_000n);
    assert.equal(milestone(4_200_001n), 4_200_000n);
    assert.equal(milestone(10_500_000n), 10_500_000n);
    assert.equal(milestone(99_999_999n), 42_000_000n);
    assert.equal(milestone(105_000_000n), 105_000_000n);
    assert.equal(milestone(250_000_000n), 210_000_000n);
  });

  it('suma los depósitos de regalos una sola vez, también un segundo pago, y nunca resta', async () => {
    const g = await insertGift(sql, { network: 'signet', address: addr(1), lang: 'es', occasion: 'cumple', to: 'Tomi' });
    await run();
    assert.equal((await total()).regalos, 0n);
    received.set(addr(1), { confirmed: 0n, mempool: 30_000n });
    // Ya se miró hace un rato: no se vuelve a mirar hasta que pase el intervalo.
    await run();
    assert.equal((await total()).regalos, 0n);
    await sql`update regalos set contador_visto = now() - interval '7 hours' where id = ${g.id}`;
    await run();
    assert.equal((await total()).regalos, 30_000n);
    // Se confirma (mismo dinero) y llega un segundo pago: solo suma lo nuevo.
    received.set(addr(1), { confirmed: 30_000n, mempool: 20_000n });
    await sql`update regalos set contador_visto = now() - interval '7 hours' where id = ${g.id}`;
    await run();
    assert.equal((await total()).regalos, 50_000n);
    // Lo recupera quien regaló (la dirección se vacía, lo recibido no cambia): no resta.
    await sql`update regalos set contador_visto = now() - interval '7 hours' where id = ${g.id}`;
    await run();
    assert.equal((await total()).regalos, 50_000n);
    // En el regalo queda solo cuánto se contó, no de quién.
    const [row] = await sql<{ contado_sats: string }[]>`select contado_sats from regalos where id = ${g.id}`;
    assert.equal(row?.contado_sats, '50000');
  });

  it('carga inicial: los regalos viejos que nunca se miraron también suman', async () => {
    const g = await insertGift(sql, { network: 'signet', address: addr(2), lang: 'es', occasion: 'cumple', to: 'Ana' });
    await sql`update regalos set creado = now() - interval '200 days' where id = ${g.id}`;
    received.set(addr(2), { confirmed: 409_638n, mempool: 0n });
    await run();
    assert.equal((await total()).regalos, 409_638n);
    // Ya contado y viejo: no se vuelve a mirar.
    received.set(addr(2), { confirmed: 900_000n, mempool: 0n });
    await sql`update regalos set contador_visto = now() - interval '7 hours' where id = ${g.id}`;
    await run();
    assert.equal((await total()).regalos, 409_638n);
  });

  it('transferencias: al marcarse recibidas, al precio del día y con tope de USD 250 cada una; anunciadas no suman', async () => {
    const email = `dueno-${Date.now()}@example.com`;
    const [u] = await sql<{ id: string }[]>`insert into usuarios (email, email_huella, idioma) values (${seal(email)}, ${mailHash(email)}, 'es') returning id`;
    const lista = 'L'.repeat(22);
    await sql`insert into listas (id, red, usuario_id, xpub, titulo, ocasion, idioma, pais, moneda) values (${lista}, 'signet', ${u?.id ?? ''}, ${'v'.repeat(111)}, 'Casamiento', 'casamiento', 'es', 'AR', 'ARS')`;
    const transfer = (codigo: string, pesos: number, estado: string) =>
      sql`insert into transferencias (lista_id, codigo, monto, token_hash, estado) values (${lista}, ${codigo}, ${pesos * 100}, ${Buffer.from(codigo.padEnd(32, 'x'))}, ${estado})`;
    await transfer('RB-AAAA', 50_000, 'anunciada');
    await transfer('RB-BBBB', 100_000, 'recibida');
    // USD 250 a 100.000 por BTC son 250.000 sats: esta suma solo eso.
    await transfer('RB-CCCC', 1_000_000, 'convertida');
    await run();
    assert.equal((await total()).transferencias, 350_000n);
    await run();
    assert.equal((await total()).transferencias, 350_000n, 'cada transferencia una sola vez');
    await sql`update transferencias set estado = 'recibida' where codigo = 'RB-AAAA'`;
    await run();
    assert.equal((await total()).transferencias, 400_000n);
    // El equivalente en sats no queda guardado en la transferencia (regla 5 de docs/operacion.md).
    const cols = await sql<{ column_name: string }[]>`select column_name from information_schema.columns where table_name = 'transferencias'`;
    assert.ok(cols.some((c) => c.column_name === 'contada'));
  });

  it('la API pública da solo el hito, y nada por debajo del piso', async () => {
    const app = createApp({ sql, chain, price, network: signet });
    const hito = async () => ((await (await app.request('/api/contador')).json()) as { hito: string | null }).hito;
    await sql`insert into contador (red, regalos_sats, aportes_sats, transferencias_sats) values ('signet', 409638, 0, 0)`;
    assert.equal(await hito(), null);
    await sql`update contador set aportes_sats = 700000, transferencias_sats = 1234 where red = 'signet'`;
    assert.equal(await hito(), '1050000');
  });
});
