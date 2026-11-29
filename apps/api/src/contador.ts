import type { ArsPriceClient, ChainClient, PriceClient } from './chain.ts';
import type { Sql } from './db.ts';

// Contador público de regalos realizados, medidos en sats (handoff 2026-11-29). Se cuenta la
// intención de regalar: el depósito a un regalo o a un aporte en bitcoin cuando el servidor lo ve
// en la red (confirmado o en la mempool), y la transferencia en moneda local cuando quien armó la
// lista la marca como recibida, al precio del día y con tope. Nunca baja: un regalo recuperado,
// perdido o sin abrir sigue contando. La API pública devuelve solo el hito, nunca el total.

/** Tope por transferencia para lo que entra al contador (en el producto no tiene tope). */
export const TRANSFER_CAP_USD = 250;
/** Hasta cruzar este hito el contador no se publica (solo se ve en el admin). */
export const PUBLIC_FLOOR_SATS = 1_050_000n;
/** Cuántos regalos y aportes se miran en la cadena por pasada de la tarea programada. */
const BATCH = 40;
/** Después de la primera vez, un regalo o aporte se vuelve a mirar cada tanto mientras es reciente. */
const RECHECK = '6 hours';
const RECENT = '30 days';

/**
 * El hito más alto que no supera el total: serie 1-2-5 sobre el 21 (210 mil, 420 mil, 1,05
 * millones, 2,1 millones…). null por debajo del piso de publicación.
 */
export function milestone(total: bigint): bigint | null {
  if (total < PUBLIC_FLOOR_SATS) return null;
  let best = PUBLIC_FLOOR_SATS;
  for (let scale = 10n; scale <= total; scale *= 10n) {
    for (const m of [21n, 42n, 105n]) {
      const v = m * scale;
      if (v <= total && v > best) best = v;
    }
  }
  return best;
}

export interface CounterTotals {
  readonly regalos: bigint;
  readonly aportes: bigint;
  readonly transferencias: bigint;
}

export async function counterTotals(sql: Sql, network: string): Promise<CounterTotals> {
  const [row] = await sql<{ regalos_sats: string; aportes_sats: string; transferencias_sats: string }[]>`
    select regalos_sats, aportes_sats, transferencias_sats from contador where red = ${network}`;
  return {
    regalos: BigInt(row?.regalos_sats ?? 0),
    aportes: BigInt(row?.aportes_sats ?? 0),
    transferencias: BigInt(row?.transferencias_sats ?? 0),
  };
}

export const counterTotal = (t: CounterTotals): bigint => t.regalos + t.aportes + t.transferencias;

type Column = 'regalos_sats' | 'aportes_sats' | 'transferencias_sats';

async function add(sql: Sql, network: string, column: Column, sats: bigint): Promise<void> {
  if (sats <= 0n) return;
  await sql`
    insert into contador (red, ${sql(column)}) values (${network}, ${sats.toString()})
    on conflict (red) do update set ${sql(column)} = contador.${sql(column)} + excluded.${sql(column)}`;
}

/**
 * Mira en la cadena los depósitos de regalos y aportes que todavía no se miraron (la primera
 * pasada recorre todo lo anterior) y, mientras son recientes, cada tanto, por si llegó un segundo
 * pago. Suma lo nuevo y deja anotado cuánto se contó. Devuelve cuántos sats sumó.
 */
async function countDeposits(deps: { sql: Sql; chain: ChainClient; network: string }, table: 'regalos' | 'aportes'): Promise<bigint> {
  const { sql, chain, network } = deps;
  const rows =
    table === 'regalos'
      ? await sql<{ id: string; direccion: string; contado_sats: string }[]>`
          select id::text, direccion, contado_sats from regalos
          where red = ${network}
            and (contador_visto is null or (creado > now() - ${RECENT}::interval and contador_visto < now() - ${RECHECK}::interval))
          order by contador_visto nulls first, creado limit ${BATCH}`
      : await sql<{ id: string; direccion: string; contado_sats: string }[]>`
          select a.id::text, a.direccion, a.contado_sats from aportes a join listas l on l.id = a.lista_id
          where l.red = ${network}
            and (a.contador_visto is null or (a.creado > now() - ${RECENT}::interval and a.contador_visto < now() - ${RECHECK}::interval))
          order by a.contador_visto nulls first, a.creado limit ${BATCH}`;
  let added = 0n;
  for (const r of rows) {
    let funded: bigint;
    try {
      const stats = await chain.addressStats(r.direccion);
      funded = stats.confirmedFunded + stats.mempoolFunded;
    } catch {
      continue; // Sin cadena, se vuelve a probar en la próxima pasada.
    }
    const before = BigInt(r.contado_sats);
    const delta = funded > before ? funded - before : 0n;
    await sql.begin(async (tx) => {
      const updated =
        table === 'regalos'
          ? await tx`update regalos set contado_sats = ${(before + delta).toString()}, contador_visto = now() where id = ${r.id} and contado_sats = ${before.toString()} returning id`
          : await tx`update aportes set contado_sats = ${(before + delta).toString()}, contador_visto = now() where id = ${r.id} and contado_sats = ${before.toString()} returning id`;
      if (updated.length === 1) await add(tx as unknown as Sql, network, table === 'regalos' ? 'regalos_sats' : 'aportes_sats', delta);
    });
    added += delta;
  }
  return added;
}

/** Precio de 1 BTC en la moneda de la lista, o null si no tenemos fuente para esa moneda. */
async function btcIn(currency: string, price: PriceClient, arsPrice: ArsPriceClient | undefined): Promise<number | null> {
  if (currency === 'USD') return price.btcUsd();
  if (currency === 'ARS' && arsPrice !== undefined) return (await arsPrice.btcArs()).price;
  return null;
}

/**
 * Suma las transferencias que quien armó la lista ya marcó como recibidas (o convertidas, que
 * antes estuvieron recibidas) y todavía no se contaron: al precio de hoy, con tope de USD 250
 * cada una. Las monedas sin precio quedan sin contar hasta que haya fuente.
 */
async function countTransfers(deps: { sql: Sql; price: PriceClient; arsPrice?: ArsPriceClient | undefined; network: string }): Promise<bigint> {
  const { sql, price, arsPrice, network } = deps;
  const rows = await sql<{ id: string; monto: string; moneda: string }[]>`
    select t.id::text, t.monto, l.moneda from transferencias t join listas l on l.id = t.lista_id
    where l.red = ${network} and not t.contada and t.estado in ('recibida', 'convertida') and l.moneda is not null
    order by t.id limit ${BATCH}`;
  if (rows.length === 0) return 0n;
  let usd: number;
  try {
    usd = await price.btcUsd();
  } catch {
    return 0n;
  }
  const cap = BigInt(Math.floor((TRANSFER_CAP_USD / usd) * 1e8));
  const prices = new Map<string, number | null>();
  let added = 0n;
  for (const r of rows) {
    if (!prices.has(r.moneda)) prices.set(r.moneda, await btcIn(r.moneda, price, arsPrice).catch(() => null));
    const perBtc = prices.get(r.moneda) ?? null;
    if (perBtc === null || perBtc <= 0) continue;
    // monto está en la unidad menor de la moneda (centavos).
    const sats = BigInt(Math.floor((Number(r.monto) / 100 / perBtc) * 1e8));
    const counted = sats < cap ? sats : cap;
    await sql.begin(async (tx) => {
      const updated = await tx`update transferencias set contada = true where id = ${r.id} and not contada returning id`;
      if (updated.length === 1) await add(tx as unknown as Sql, network, 'transferencias_sats', counted);
    });
    added += counted;
  }
  return added;
}

/** La parte del contador de la tarea programada. Devuelve cuántos sats sumó en esta pasada. */
export async function updateCounter(deps: { sql: Sql; chain: ChainClient; price: PriceClient; arsPrice?: ArsPriceClient | undefined; network: string }): Promise<string> {
  const gifts = await countDeposits(deps, 'regalos');
  const contributions = await countDeposits(deps, 'aportes');
  const transfers = await countTransfers(deps);
  return (gifts + contributions + transfers).toString();
}
