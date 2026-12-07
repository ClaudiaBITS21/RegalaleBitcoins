import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { getNetwork } from '@regalale/core';
import type { Mail } from '../src/mail.ts';
import type { ChainClient, PriceClient } from '../src/chain.ts';
import { createApp } from '../src/app.ts';
import { createAccount, createSession } from '../src/accounts.ts';
import { connect, migrate, type Sql } from '../src/db.ts';
import { parseBuyLink, sameDomain, slugify } from '../src/exchanges.ts';

const DB = process.env.DATABASE_URL_TEST ?? 'postgres://regalale:regalale@127.0.0.1:5432/regalale_test';
const ADMIN = 'admin@regalale.test';
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, 3)]);

let sql: Sql;
let app: ReturnType<typeof createApp>;
let mails: Mail[] = [];

/** Una cuenta nueva (o la que ya existe con ese mail) y su id. */
async function accountId(email: string): Promise<string> {
  return (await createAccount(sql, { email, lang: 'es', credential: null })).id;
}
const cookie = async (id: string, method: 'passkey' | 'link' = 'passkey') => `__session=${await createSession(sql, id, method)}`;
let adminId = '';
const req = (path: string, body?: unknown, cookie?: string) =>
  app.request(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(cookie === undefined ? {} : { cookie }), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

describe('Exchanges: link de invitación (versión gratis)', () => {
  before(async () => {
    sql = connect(DB);
    await migrate(sql);
  });
  after(async () => {
    await sql.end();
  });
  beforeEach(async () => {
    mails = [];
    await sql`delete from exchanges`;
    await sql`delete from sesiones`;
    const { mailHash } = await import('../src/secreto.ts');
    await sql`delete from usuarios where email_huella = ${mailHash(ADMIN)}`;
    adminId = await accountId(ADMIN);
    app = createApp({
      sql,
      chain: {} as ChainClient,
      price: { btcUsd: async () => 100_000 } as PriceClient,
      network: getNetwork('signet'),
      adminEmails: [ADMIN],
      accounts: { origins: ['https://regalale.test'], publicUrl: 'https://regalale.test', mailer: { send: async (m) => void mails.push(m) }, cookieSecure: true },
    });
  });

  it('ayudas: slug del nombre, link https y mail del dominio (E5)', () => {
    assert.equal(slugify('Coincaex Guatemala'), 'coincaex-guatemala');
    assert.equal(slugify('Ñandú Exchange!'), 'nandu-exchange');
    assert.throws(() => parseBuyLink('http://coincaex.com'));
    assert.throws(() => parseBuyLink('https://user:pass@coincaex.com'));
    assert.equal(parseBuyLink('https://www.coincaex.com/comprar'), 'https://www.coincaex.com/comprar');
    assert.ok(sameDomain('ana@coincaex.com', 'https://www.coincaex.com/comprar'));
    assert.ok(sameDomain('ana@coincaex.com', 'https://app.coincaex.com/'));
    assert.ok(!sameDomain('ana@gmail.com', 'https://coincaex.com/'));
  });

  it('nada es público hasta que lo aprueba un admin; cambiar el link lo vuelve a pendiente (E6)', async () => {
    const exId = await accountId(`ops-${Date.now()}@coincaex.com`);
    const ex = await cookie(exId);
    const datos = { nombre: 'Coincaex', linkCompra: 'https://coincaex.com/comprar', paises: ['GT', 'HN', 'SV', 'CR'], logo: PNG.toString('base64') };
    assert.equal((await req('/api/cuenta/exchange', { ...datos, paises: ['XX'] }, ex)).status, 400);
    const creado = (await (await req('/api/cuenta/exchange', datos, ex)).json()) as { exchange: { estado: string; link: string | null; mailDelDominio: boolean } };
    assert.equal(creado.exchange.estado, 'borrador');
    assert.equal(creado.exchange.link, null);
    assert.equal(creado.exchange.mailDelDominio, true);
    assert.equal((await req('/api/exchanges/coincaex')).status, 404);
    assert.equal((await req('/api/cuenta/exchange/logo.png', undefined, ex)).status, 200);

    // Pide la activación: aviso al admin.
    assert.equal(((await (await req('/api/cuenta/exchange/activacion', {}, ex)).json()) as { estado: string }).estado, 'pendiente');
    assert.match(mails.at(-1)?.subject ?? '', /Pedido de activación de exchange: Coincaex/);
    assert.equal((await req('/api/exchanges/coincaex')).status, 404);

    // Solo un admin, y con passkey.
    const adminLink = await cookie(adminId, 'link');
    const lista = (await (await req('/api/admin/exchanges', undefined, adminLink)).json()) as { exchanges: Array<{ id: string; estado: string; slug: string }> };
    const id = lista.exchanges[0]?.id ?? '';
    assert.equal(lista.exchanges[0]?.slug, 'coincaex');
    assert.equal((await req(`/api/admin/exchanges/${id}`, { accion: 'aprobar' }, adminLink)).status, 403);
    assert.equal((await req(`/api/admin/exchanges/${id}`, { accion: 'aprobar' }, ex)).status, 404);
    const adminPk = await cookie(adminId);
    const ok = (await (await req(`/api/admin/exchanges/${id}`, { accion: 'aprobar' }, adminPk)).json()) as { estado: string; link: string };
    assert.equal(ok.estado, 'activo');
    assert.equal(ok.link, 'https://regalale.test/de/coincaex');
    const pub = (await (await req('/api/exchanges/coincaex')).json()) as { nombre: string; linkCompra: string; paises: string[]; logo: string; plus: boolean };
    assert.deepEqual(pub.paises, ['CR', 'GT', 'HN', 'SV']);
    assert.equal(pub.plus, false);
    assert.equal(pub.linkCompra, 'https://coincaex.com/comprar');
    assert.equal((await req(pub.logo)).headers.get('content-type'), 'image/png');

    // E6: cambiar el link de compra lo saca del aire hasta que se apruebe de nuevo.
    const ex2 = ex;
    const cambiado = (await (await req('/api/cuenta/exchange', { ...datos, logo: undefined, linkCompra: 'https://coincaex.com/otro' }, ex2)).json()) as { exchange: { estado: string } };
    assert.equal(cambiado.exchange.estado, 'pendiente');
    assert.equal((await req('/api/exchanges/coincaex')).status, 404);
    assert.match(mails.at(-1)?.subject ?? '', /volver a aprobar/);
    // Cambiar solo los países no lo saca del aire.
    await req(`/api/admin/exchanges/${id}`, { accion: 'aprobar' }, adminPk);
    assert.equal(((await (await req('/api/cuenta/exchange', { ...datos, logo: undefined, linkCompra: 'https://coincaex.com/otro', paises: ['GT'] }, ex2)).json()) as { exchange: { estado: string } }).exchange.estado, 'activo');

    // Análisis interno: nivel y nota, solo en el admin (con el link del mail alcanza).
    assert.equal((await req(`/api/admin/exchanges/${id}`, { accion: 'analisis', nivel: 'raro' }, adminLink)).status, 400);
    assert.equal((await req(`/api/admin/exchanges/${id}`, { accion: 'analisis', nivel: 'atencion', nota: 'Sin registro visible en su web' }, adminLink)).status, 200);
    const analizado = ((await (await req('/api/admin/exchanges', undefined, adminLink)).json()) as { exchanges: Array<{ analisis: string; analisisNota: string; analisisFecha: string | null }> }).exchanges[0];
    assert.equal(analizado?.analisis, 'atencion');
    assert.equal(analizado?.analisisNota, 'Sin registro visible en su web');
    assert.ok(analizado?.analisisFecha !== null);
    assert.ok(!JSON.stringify(await (await req('/api/exchanges/coincaex')).json()).includes('analisis'));

    // El plus se ve en el endpoint público: con él aparece en «Vendelos» (1/12/2026).
    assert.equal((await req(`/api/admin/exchanges/${id}`, { accion: 'plus', plus: true }, adminPk)).status, 200);
    assert.equal(((await (await req('/api/exchanges/coincaex')).json()) as { plus: boolean }).plus, true);

    // Argentina (7/12/2026): sin el convenio firmado no se muestra ahí; el resto de sus países, normal.
    assert.equal((await req('/api/cuenta/exchange', { ...datos, logo: undefined, linkCompra: 'https://coincaex.com/otro', paises: ['GT', 'AR'] }, ex2)).status, 200);
    const paisesPub = async () => ((await (await req('/api/exchanges/coincaex')).json()) as { paises: string[] }).paises;
    assert.deepEqual(await paisesPub(), ['GT']);
    assert.equal(((await (await req('/api/cuenta/exchange', undefined, ex2)).json()) as { exchange: { convenioAr: string | null } }).exchange.convenioAr, null);
    assert.equal((await req(`/api/admin/exchanges/${id}`, { accion: 'convenio', firmado: true }, adminLink)).status, 403);
    assert.equal((await req(`/api/admin/exchanges/${id}`, { accion: 'convenio', firmado: 'si' }, adminPk)).status, 400);
    const conv = (await (await req(`/api/admin/exchanges/${id}`, { accion: 'convenio', firmado: true }, adminPk)).json()) as { convenioAr: string | null };
    assert.ok(conv.convenioAr !== null);
    assert.deepEqual((await paisesPub()).sort(), ['AR', 'GT']);
    assert.equal((await sql`select count(*) as n from registro_admin where accion = 'exchange_convenio_ar'`)[0]?.n, '1');
    assert.equal((await req(`/api/admin/exchanges/${id}`, { accion: 'convenio', firmado: false }, adminPk)).status, 200);
    assert.deepEqual(await paisesPub(), ['GT']);

    // Pausar lo saca del aire.
    assert.equal(((await (await req(`/api/admin/exchanges/${id}`, { accion: 'pausar' }, adminPk)).json()) as { estado: string }).estado, 'pausado');
    assert.equal((await req('/api/exchanges/coincaex')).status, 404);
  });

  it('E5: con un mail de otro dominio, el admin solo lo aprueba con la excepción', async () => {
    const ex = await cookie(await accountId(`ops-${Date.now()}@gmail.com`));
    await req('/api/cuenta/exchange', { nombre: 'Otro Exchange', linkCompra: 'https://otro.exchange/', paises: ['MX'], logo: PNG.toString('base64') }, ex);
    await req('/api/cuenta/exchange/activacion', {}, ex);
    assert.match(mails.at(-1)?.text ?? '', /NO es del dominio/);
    const admin = await cookie(adminId);
    const [{ id }] = (await (await req('/api/admin/exchanges', undefined, admin)).json() as { exchanges: Array<{ id: string }> }).exchanges as [{ id: string }];
    const sin = await req(`/api/admin/exchanges/${id}`, { accion: 'aprobar' }, admin);
    assert.equal(sin.status, 409);
    assert.equal(((await sin.json()) as { error: string }).error, 'mail_de_otro_dominio');
    assert.equal((await req(`/api/admin/exchanges/${id}`, { accion: 'aprobar', excepcionDominio: true, slug: 'otro' }, admin)).status, 200);
    assert.equal((await req('/api/exchanges/otro')).status, 200);
  });

  it('«Me interesa»: un aviso por función y por día', async () => {
    const ex = await cookie(await accountId(`ops2-${Date.now()}@coincaex.com`));
    await req('/api/cuenta/exchange', { nombre: 'Coincaex', linkCompra: 'https://coincaex.com/', paises: ['GT'] }, ex);
    assert.equal((await req('/api/cuenta/exchange/interes', { funcion: 'cualquiera' }, ex)).status, 400);
    await req('/api/cuenta/exchange/interes', { funcion: 'vender' }, ex);
    await req('/api/cuenta/exchange/interes', { funcion: 'vender' }, ex);
    assert.equal(mails.filter((m) => m.subject.includes('Me interesa')).length, 1);
    // Sin logo no se puede pedir la activación.
    assert.equal((await req('/api/cuenta/exchange/activacion', {}, ex)).status, 409);
  });
});
