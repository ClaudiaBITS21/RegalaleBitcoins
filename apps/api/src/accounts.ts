import { createHash, randomBytes } from 'node:crypto';
import type { Lang } from '@regalale/core';
import { countSignup, type SignupStats } from './altas.ts';
import type { Sql } from './db.ts';
import { grantWelcome } from './credits.ts';
import { mailHash, open, seal } from './secreto.ts';

// Cuentas de quien regala. Los tokens (sesión, link por mail) se guardan solo como hash:
// una copia de la base no alcanza para entrar.

export interface Account {
  readonly id: string;
  readonly email: string;
  readonly lang: Lang;
  /** Si la sesión se abrió con passkey (y no con un link por mail). */
  readonly viaPasskey?: boolean;
  /** La passkey con la que se abrió la sesión (si fue con passkey). */
  readonly credentialId?: string | null;
}

export interface Credential {
  readonly id: string;
  readonly accountId: string;
  readonly publicKey: Buffer;
  readonly alg: number;
  readonly signCount: number;
  readonly vault: string | null;
}

const hash = (token: string): Buffer => createHash('sha256').update(token).digest();
export const newToken = (): string => randomBytes(32).toString('base64url');

export const SESSION_DAYS = 30;
const CHALLENGE_MINUTES = 5;

/** Mail normalizado: sin espacios y en minúsculas. null si no parece un mail. */
export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length < 3 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

/**
 * La forma canónica de un mail, solo para comparar en las altas (aj-016, 4/12/2026): sin lo que va
 * del «+» a la «@» en cualquier dominio; en Gmail, además sin puntos antes de la «@», y
 * googlemail.com es gmail.com. La cuenta sigue usando el mail tal como se escribió.
 */
export function canonicalEmail(email: string): string {
  const at = email.lastIndexOf('@');
  let local = email.slice(0, at);
  let domain = email.slice(at + 1);
  const plus = local.indexOf('+');
  if (plus >= 0) local = local.slice(0, plus);
  if (domain === 'googlemail.com') domain = 'gmail.com';
  if (domain === 'gmail.com') local = local.replace(/\./g, '');
  return `${local}@${domain}`;
}

/** Huella de la forma canónica (la misma clave que la del mail, con otro prefijo). */
export const canonicalHash = (email: string): Buffer => mailHash(`canonica:${canonicalEmail(email)}`);

/**
 * La cuenta que ya tiene ese mail o una variante (aj-016): la del mail exacto o, si no, alguna con la
 * misma forma canónica. Solo para las altas.
 */
export async function findAccountForSignup(sql: Sql, email: string): Promise<Account | null> {
  const exact = await findAccountByEmail(sql, email);
  if (exact !== null) return exact;
  const [r] = await sql<{ id: string; email: string; idioma: Lang }[]>`
    select id, email, idioma from usuarios where email_canonica = ${canonicalHash(email)} order by creado limit 1`;
  return r === undefined ? null : { id: r.id, email: open(r.email), lang: r.idioma };
}

/** Completa la huella canónica de las cuentas de antes (al arrancar; idempotente). No une ninguna. */
export async function fillCanonicalHashes(sql: Sql): Promise<number> {
  let n = 0;
  for (const u of await sql<{ id: string; email: string }[]>`select id, email from usuarios where email_canonica is null`) {
    const plain = u.email.startsWith('m1.') ? open(u.email) : u.email;
    await sql`update usuarios set email_canonica = ${canonicalHash(plain)} where id = ${u.id} and email_canonica is null`;
    n++;
  }
  return n;
}

export async function createChallenge(sql: Sql, kind: 'registro' | 'ingreso'): Promise<string> {
  const challenge = newToken();
  await sql`delete from desafios where expira < now()`;
  await sql`insert into desafios (desafio, tipo, expira) values (${challenge}, ${kind}, now() + make_interval(mins => ${CHALLENGE_MINUTES}))`;
  return challenge;
}

/** Consume el desafío (una sola vez). false si no existe, venció o es de otro tipo. */
export async function consumeChallenge(sql: Sql, challenge: string, kind: 'registro' | 'ingreso'): Promise<boolean> {
  const rows = await sql`delete from desafios where desafio = ${challenge} and tipo = ${kind} and expira > now() returning desafio`;
  return rows.length === 1;
}

export async function findAccountByEmail(sql: Sql, email: string): Promise<Account | null> {
  // Por la huella: el mail se guarda sellado (secreto.ts). Las cuentas todavía sin sellar, por el mail.
  const [r] = await sql<{ id: string; email: string; idioma: Lang }[]>`
    select id, email, idioma from usuarios where email_huella = ${mailHash(email)} or (email_huella is null and email = ${email})`;
  return r === undefined ? null : { id: r.id, email: open(r.email), lang: r.idioma };
}

export async function createAccount(
  sql: Sql,
  a: { email: string; lang: Lang; credential: Omit<Credential, 'accountId'> | null; stats?: SignupStats; welcomeLater?: boolean },
): Promise<Account> {
  return sql.begin(async (tx) => {
    const later = a.welcomeLater === true;
    const [u] = await tx<{ id: string }[]>`
      insert into usuarios (email, email_huella, email_canonica, idioma, bienvenida_pendiente)
      values (${seal(a.email)}, ${mailHash(a.email)}, ${canonicalHash(a.email)}, ${a.lang}, ${later}) returning id`;
    const id = (u as { id: string }).id;
    const c = a.credential;
    // Sin credencial: cuenta con solo el mail (quien regala con el código de 12 palabras).
    if (c !== null) {
      await tx`
        insert into credenciales (id, usuario_id, clave_publica, alg, contador, boveda)
        values (${c.id}, ${id}, ${c.publicKey}, ${c.alg}, ${c.signCount}, ${c.vault})`;
    }
    // aj-016: desde un navegador donde ya hubo otra cuenta, la bienvenida llega al confirmar el mail.
    if (!later) await grantWelcome(tx, id);
    // Solo el contador estadístico (altas.ts): nada queda en la cuenta.
    if (a.stats !== undefined) await countSignup(tx, a.stats);
    return { id, email: a.email, lang: a.lang };
  });
}

export async function findCredential(sql: Sql, id: string): Promise<Credential | null> {
  const [r] = await sql<{ id: string; usuario_id: string; clave_publica: Buffer; alg: number; contador: string; boveda: string | null }[]>`
    select id, usuario_id, clave_publica, alg, contador, boveda from credenciales where id = ${id}`;
  return r === undefined
    ? null
    : { id: r.id, accountId: r.usuario_id, publicKey: r.clave_publica, alg: r.alg, signCount: Number(r.contador), vault: r.boveda };
}

export async function touchCredential(sql: Sql, id: string, signCount: number): Promise<void> {
  await sql`update credenciales set contador = ${signCount}, usada = now() where id = ${id}`;
}

export async function accountCredentials(sql: Sql, accountId: string): Promise<Array<{ id: string; prf: boolean }>> {
  const rows = await sql<{ id: string; prf: boolean }[]>`select id, boveda is not null as prf from credenciales where usuario_id = ${accountId} order by creada`;
  return rows.map((r) => ({ id: r.id, prf: r.prf }));
}

export async function createSession(sql: Sql, accountId: string, method: 'passkey' | 'link' | 'mail', credentialId: string | null = null): Promise<string> {
  const token = newToken();
  await sql`delete from sesiones where expira < now()`;
  await sql`insert into sesiones (token_hash, usuario_id, expira, metodo, credencial) values (${hash(token)}, ${accountId}, now() + make_interval(days => ${SESSION_DAYS}), ${method}, ${credentialId})`;
  return token;
}

export async function sessionAccount(sql: Sql, token: string | undefined): Promise<Account | null> {
  if (token === undefined || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [r] = await sql<{ id: string; email: string; idioma: Lang; metodo: 'passkey' | 'link' | 'mail'; credencial: string | null }[]>`
    select u.id, u.email, u.idioma, s.metodo, s.credencial from sesiones s join usuarios u on u.id = s.usuario_id
    where s.token_hash = ${hash(token)} and s.expira > now()`;
  return r === undefined ? null : { id: r.id, email: open(r.email), lang: r.idioma, viaPasskey: r.metodo === 'passkey', credentialId: r.credencial };
}

export async function deleteSession(sql: Sql, token: string | undefined): Promise<void> {
  if (token !== undefined) await sql`delete from sesiones where token_hash = ${hash(token)}`;
}

/** Link de un solo uso para entrar desde el mail. */
export async function createMailLink(sql: Sql, accountId: string, minutes: number): Promise<string> {
  const token = newToken();
  await sql`delete from enlaces where expira < now() - interval '1 day'`;
  await sql`insert into enlaces (token_hash, usuario_id, expira) values (${hash(token)}, ${accountId}, now() + make_interval(mins => ${minutes}))`;
  return token;
}

export async function redeemMailLink(sql: Sql, token: string): Promise<Account | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [r] = await sql<{ usuario_id: string }[]>`
    update enlaces set usado = now() where token_hash = ${hash(token)} and usado is null and expira > now() returning usuario_id`;
  if (r === undefined) return null;
  const u = await sql.begin(async (tx) => {
    const [row] = await tx<{ id: string; email: string; idioma: Lang; pendiente: boolean }[]>`
      update usuarios set verificado = coalesce(verificado, now()), bienvenida_pendiente = false
      where id = ${r.usuario_id}
      returning id, email, idioma, (select bienvenida_pendiente from usuarios where id = ${r.usuario_id}) as pendiente`;
    // aj-016: la bienvenida que quedó esperando, al confirmar el mail (una sola vez).
    if (row?.pendiente === true) await grantWelcome(tx, row.id);
    return row;
  });
  return u === undefined ? null : { id: u.id, email: open(u.email), lang: u.idioma };
}

export interface AccountGift {
  readonly id: string;
  readonly address: string;
  readonly index: number | null;
  readonly lang: Lang;
  readonly occasion: string;
  readonly occasionFree: string | null;
  readonly to: string | null;
  readonly from: string | null;
  /** Tarjeta cifrada con el link (08/11/2026). */
  readonly card: string | null;
  readonly satsExpected: string | null;
  readonly claimTxid: string | null;
  readonly claimKind: string | null;
  readonly createdAt: Date;
  /** Estilo de la tarjeta (para la miniatura del panel). */
  readonly style: string;
  /** Cuándo se abrió (reclamó o recuperó); null si todavía no. */
  readonly claimedAt: Date | null;
  /** Lo que se puso al armarlo: moneda, monto y la cotización del dólar ese día. */
  readonly currency: string | null;
  readonly amount: number | null;
  readonly usdPerBtc: number | null;
  /** Solo en regalos multifirma: huella y ruta de la clave de la billetera del que regala. */
  readonly recoveryPath: string | null;
  /** Cuándo lo descartó quien lo armó (sin pagar); null si no. */
  readonly discardedAt: Date | null;
  readonly message: string;
  /** Si quien recibe ve cuánto vale en plata. */
  readonly showValue: boolean;
  /** Cuándo se subió la imagen para compartir el link; null si no tiene. */
  readonly previewAt: Date | null;
  /** Si ya se resolvió el crédito del regalo (se puede desvincular de la cuenta). */
  readonly creditResolved: boolean;
  /** Si tiene llave de edición (regalos de antes de la etapa D: no). */
  readonly hasEditKey: boolean;
}

export async function accountGifts(sql: Sql, accountId: string, limit = 200): Promise<AccountGift[]> {
  return giftsWhere(sql, sql`usuario_id = ${accountId}`, limit);
}

/** Los regalos de la lista cifrada de una cuenta, por id (etapa D: ya no dicen de qué cuenta son). */
export async function giftsByIds(sql: Sql, ids: readonly string[]): Promise<AccountGift[]> {
  if (ids.length === 0) return [];
  return giftsWhere(sql, sql`id = any(${sql.array(ids as string[])}::text[])`, ids.length);
}

async function giftsWhere(sql: Sql, where: ReturnType<Sql>, limit: number): Promise<AccountGift[]> {
  const rows = await sql<
    { id: string; direccion: string; indice: number | null; idioma: Lang; ocasion: string; ocasion_libre: string | null; para: string | null; de: string | null; tarjeta: string | null; sats_esperados: string | null; reclamo_txid: string | null; reclamo_tipo: string | null; creado: Date; estilo: string; reclamado: Date | null; moneda: string | null; monto: string | null; usd_por_btc: string | null; recupero_ruta: string | null; descartado: Date | null; mensaje: string; mostrar_valor: boolean; vista_creada: Date | null; credito: Date | null; tiene_llave: boolean }[]
  >`select id, direccion, indice, idioma, ocasion, ocasion_libre, para, de, tarjeta, sats_esperados, reclamo_txid, reclamo_tipo, creado, estilo, reclamado, moneda, monto, usd_por_btc, recupero_ruta, descartado, mensaje, mostrar_valor, credito, llave_edicion is not null as tiene_llave,
      (select v.creada from vistas v where v.regalo_id = regalos.id) as vista_creada
    from regalos where ${where} order by creado desc limit ${limit}`;
  return rows.map((r) => ({
    id: r.id,
    address: r.direccion,
    index: r.indice,
    lang: r.idioma,
    occasion: r.ocasion,
    occasionFree: r.ocasion_libre,
    to: r.para,
    from: r.de,
    card: r.tarjeta,
    satsExpected: r.sats_esperados,
    claimTxid: r.reclamo_txid,
    claimKind: r.reclamo_tipo,
    createdAt: r.creado,
    style: r.estilo,
    claimedAt: r.reclamado,
    currency: r.moneda,
    amount: r.monto === null ? null : Number(r.monto),
    usdPerBtc: r.usd_por_btc === null ? null : Number(r.usd_por_btc),
    recoveryPath: r.recupero_ruta,
    discardedAt: r.descartado,
    message: r.mensaje,
    showValue: r.mostrar_valor,
    previewAt: r.vista_creada,
    creditResolved: r.credito !== null,
    hasEditKey: r.tiene_llave,
  }));
}

/** La clave de recupero cifrada de la cuenta (null si usa el modo común). */
export async function accountRecoveryKey(sql: Sql, accountId: string): Promise<string | null> {
  const [r] = await sql<{ recupero: string | null }[]>`select recupero from usuarios where id = ${accountId}`;
  return r?.recupero ?? null;
}

export async function setAccountRecoveryKey(sql: Sql, accountId: string, sealed: string | null): Promise<void> {
  await sql`update usuarios set recupero = ${sealed} where id = ${accountId}`;
}

/** El próximo índice libre: el contador de la cuenta (los regalos desvinculados ya no se ven). */
export async function nextGiftIndex(sql: Sql, accountId: string): Promise<number> {
  const [r] = await sql<{ n: number | null }[]>`
    select greatest((select proximo_indice from usuarios where id = ${accountId}), (select max(indice) + 1 from regalos where usuario_id = ${accountId})) as n`;
  return r?.n ?? 0;
}
