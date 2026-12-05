import { isLang, isSealedCard, isSealedGiftList } from '@regalale/core';
import type { Context, Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { findAccountForSignup,
  type Account,
  accountCredentials,
  accountGifts,
  accountRecoveryKey,
  consumeChallenge,
  createAccount,
  createChallenge,
  createMailLink,
  createSession,
  deleteSession,
  findAccountByEmail,
  findCredential,
  giftsByIds,
  nextGiftIndex,
  normalizeEmail,
  redeemMailLink,
  SESSION_DAYS,
  sessionAccount,
  setAccountRecoveryKey,
  touchCredential,
} from './accounts.ts';
import { parseSignupStats } from './altas.ts';
import { LIMITS } from './app.ts';
import type { ArsPriceClient, ChainClient, PriceClient } from './chain.ts';
import type { Sql } from './db.ts';
import { isAdmin } from './admins.ts';
import { balance, canGive, chargingActive, features, hasPlanFeatures } from './credits.ts';
import { ApiError } from './errors.ts';
import { EDIT_KEY, editKeyFrom, ownsGift, panelGifts, refundUnlinked, unlinkGifts, unlinkedRef } from './desvincular.ts';
import { pendingFor } from './gifts.ts';
import { confirmMail, loginMail, type Mailer } from './mail.ts';
import { RateLimiter } from './ratelimit.ts';
import { parsePreview } from './share.ts';
import { text } from './validate.ts';
import { verifyAssertion, verifyRegistration, WebAuthnError } from './webauthn.ts';
import { open } from './secreto.ts';

// Cuentas de quien regala: registro e ingreso con passkey, link por mail y panel.
// Sesión en la cookie "__session" (Firebase Hosting solo deja pasar esa) con HttpOnly,
// Secure y SameSite=Strict; además, los POST tienen que venir de un origen permitido.

export interface AccountConfig {
  /** Orígenes desde los que se aceptan passkeys y pedidos (https://regalalebitcoins.web.app, …). */
  readonly origins: readonly string[];
  /** Base de los links que van por mail. */
  readonly publicUrl: string;
  readonly mailer: Mailer;
  readonly cookieSecure: boolean;
  /**
   * aj-016: altas por conexión en 24 horas, con passkey y con solo mail, cada una con su cuenta
   * (holgado: en un evento todos salen por la misma wifi). Al llegar, no deja crear hasta 24 h después.
   */
  readonly signupsPerDay?: number;
}

export const SESSION_COOKIE = '__session';
const VAULT = /^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{20,400}$/;
const LINK_MINUTES = 20;
const CONFIRM_MINUTES = 24 * 60;
/** Nombres de error de WebAuthn que se aceptan en el diagnóstico (nada libre llega al log). */
const WEBAUTHN_ERRORS = new Set(['NotAllowedError', 'AbortError', 'InvalidStateError', 'NotSupportedError', 'SecurityError', 'ConstraintError', 'UnknownError', 'TypeError', 'Error']);

export async function currentAccount(sql: Sql, c: Context): Promise<Account | null> {
  return sessionAccount(sql, getCookie(c, SESSION_COOKIE));
}

export function registerAccountRoutes(
  app: Hono,
  deps: { sql: Sql; chain: ChainClient; config: AccountConfig; clientIp: (c: Context) => string; price?: PriceClient; arsPrice?: ArsPriceClient | undefined; adminEmails?: readonly string[]; advancedRecovery?: boolean },
): void {
  const { sql, chain, config } = deps;
  const challengeLimiter = new RateLimiter(60, 60 * 60 * 1000);
  const mailLimiter = new RateLimiter(5, 60 * 60 * 1000);
  // Cuentas con solo el mail: pocas por IP, para que no se junten regalos de bienvenida de a cientos.
  // aj-016: tope de altas por conexión en 24 horas (responsable, 4/12/2026), en memoria: la
  // dirección no se guarda en ningún lado.
  const DAY = 24 * 60 * 60 * 1000;
  const mailAccountLimiter = new RateLimiter(config.signupsPerDay ?? 20, DAY);
  const passkeyAccountLimiter = new RateLimiter(config.signupsPerDay ?? 20, DAY);
  /** aj-016: el navegador dice (solo sí o no) si ya hubo otra cuenta en él: la bienvenida espera al mail. */
  const welcomeLater = (b: Record<string, unknown>): boolean => b.otraCuenta === true;

  const startSession = async (c: Context, account: Account, method: 'passkey' | 'link', credentialId: string | null = null) => {
    const token = await createSession(sql, account.id, method, credentialId);
    setCookie(c, SESSION_COOKIE, token, {
      path: '/',
      httpOnly: true,
      secure: config.cookieSecure,
      sameSite: 'Strict',
      maxAge: SESSION_DAYS * 24 * 60 * 60,
    });
  };

  // Defensa extra contra pedidos desde otros sitios (además de SameSite=Strict).
  app.use('/api/cuenta/*', async (c, next) => {
    if (c.req.method === 'POST') {
      const origin = c.req.header('origin');
      if (origin !== undefined && !config.origins.includes(origin)) throw new ApiError(403, 'no_autorizado');
    }
    await next();
  });

  const body = async (c: Context): Promise<Record<string, unknown>> => {
    const b = (await c.req.json().catch(() => null)) as unknown;
    if (b === null || typeof b !== 'object') throw new ApiError(400, 'pedido_invalido');
    return b as Record<string, unknown>;
  };

  app.post('/api/cuenta/desafio', async (c) => {
    const ip = deps.clientIp(c);
    if (!challengeLimiter.allowed(ip)) throw new ApiError(429, 'demasiados_pedidos');
    challengeLimiter.record(ip);
    const { tipo, email } = await body(c);
    if (tipo !== 'registro' && tipo !== 'ingreso') throw new ApiError(400, 'pedido_invalido');
    // Antes de crear una passkey nueva se revisa el mail: si ya tiene cuenta, el navegador no
    // llega a crear la passkey (quedaría huérfana en el llavero y se ofrecería al entrar).
    if (tipo === 'registro' && email !== undefined) {
      const normalized = normalizeEmail(email);
      if (normalized === null) throw new ApiError(400, 'pedido_invalido');
      if ((await findAccountByEmail(sql, normalized)) !== null) throw new ApiError(409, 'cuenta_existente', 'Mail con cuenta (antes de crear la passkey).');
    }
    return c.json({ desafio: await createChallenge(sql, tipo) });
  });

  app.post('/api/cuenta/registro', async (c) => {
    const b = await body(c);
    const email = normalizeEmail(b.email);
    if (email === null) throw new ApiError(400, 'pedido_invalido');
    const lang = typeof b.idioma === 'string' && isLang(b.idioma) ? b.idioma : 'es';
    const vault = b.boveda ?? null;
    if (vault !== null && (typeof vault !== 'string' || !VAULT.test(vault))) throw new ApiError(400, 'pedido_invalido');
    // aj-016: también si ya hay una cuenta con una variante del mismo mail (juan+1@, j.uan@gmail…).
    if ((await findAccountForSignup(sql, email)) !== null) throw new ApiError(409, 'cuenta_existente');
    const ip = deps.clientIp(c);
    if (!passkeyAccountLimiter.allowed(ip)) throw new ApiError(429, 'tope_altas');
    let reg;
    try {
      reg = verifyRegistration((b.credencial ?? {}) as Parameters<typeof verifyRegistration>[0], config.origins);
    } catch (e) {
      if (e instanceof WebAuthnError) throw new ApiError(422, 'passkey_invalida', e.message);
      throw e;
    }
    if (!(await consumeChallenge(sql, reg.challenge, 'registro'))) throw new ApiError(422, 'passkey_invalida', 'Desafío vencido o usado.');
    const account = await createAccount(sql, {
      email,
      lang,
      credential: { id: reg.credentialId, publicKey: reg.publicKey, alg: reg.alg, signCount: reg.signCount, vault: vault as string | null },
      stats: parseSignupStats(b),
      welcomeLater: welcomeLater(b),
    }).catch((e: { code?: string }) => {
      if (e.code === '23505') throw new ApiError(409, 'cuenta_existente');
      throw e;
    });
    passkeyAccountLimiter.record(ip);
    await startSession(c, account, 'passkey', reg.credentialId);
    // Con passkey se puede regalar enseguida; el mail se confirma después, con este link.
    await sendConfirm(account).catch((e: Error) => console.error(`Mail de confirmación sin mandar: ${e.message}`));
    return c.json({ email: account.email }, 201);
  });

  /** Manda el link para confirmar el mail (y entrar); vale 24 horas. */
  /** Adónde lleva el link del mail: el panel o, para quien se da de alta como exchange, /exchange. */
  const landing = (destino: unknown): string => (destino === 'exchange' ? '/exchange' : '/panel');
  const sendConfirm = async (account: Account, destino?: unknown) => {
    const token = await createMailLink(sql, account.id, CONFIRM_MINUTES);
    await config.mailer.send(confirmMail(account.email, account.lang, `${config.publicUrl}${landing(destino)}#acceso=${token}`));
  };

  /**
   * Cuenta con solo el mail, para quien regala con el código de 12 palabras (sin passkey). Sin
   * passkey el mail se confirma antes de regalar (Rodolfo, 20/10): no abre sesión, manda el link y
   * la sesión se abre al canjearlo. Responde igual exista o no la cuenta (si existe, el link sirve
   * para entrar).
   */
  app.post('/api/cuenta/registro-mail', async (c) => {
    const b = await body(c);
    const email = normalizeEmail(b.email);
    if (email === null) throw new ApiError(400, 'pedido_invalido');
    const lang = typeof b.idioma === 'string' && isLang(b.idioma) ? b.idioma : 'es';
    const ip = deps.clientIp(c);
    if (!mailLimiter.allowed(ip) || !mailLimiter.allowed(email)) throw new ApiError(429, 'demasiados_pedidos');
    mailLimiter.record(ip);
    mailLimiter.record(email);
    // aj-016: con una variante del mismo mail, el link es para entrar a la cuenta que ya existe.
    let account = await findAccountForSignup(sql, email);
    if (account === null) {
      if (!mailAccountLimiter.allowed(ip)) throw new ApiError(429, 'tope_altas');
      mailAccountLimiter.record(ip);
      account = await createAccount(sql, { email, lang, credential: null, stats: parseSignupStats(b), welcomeLater: welcomeLater(b) }).catch(async (e: { code?: string }) => {
        if (e.code === '23505') return (await findAccountByEmail(sql, email)) as Account;
        throw e;
      });
    }
    await sendConfirm(account, b.destino);
    return c.json({ ok: true }, 202);
  });

  app.post('/api/cuenta/ingreso', async (c) => {
    const b = await body(c);
    const input = (b.credencial ?? {}) as Parameters<typeof verifyAssertion>[0];
    const id = typeof input.id === 'string' ? input.id : '';
    const credential = await findCredential(sql, id);
    if (credential === null) throw new ApiError(401, 'passkey_desconocida', 'Passkey desconocida.');
    let result;
    try {
      result = verifyAssertion(input, credential, config.origins);
    } catch (e) {
      if (e instanceof WebAuthnError) throw new ApiError(401, 'passkey_invalida', e.message);
      throw e;
    }
    if (!(await consumeChallenge(sql, result.challenge, 'ingreso'))) throw new ApiError(401, 'passkey_invalida', 'Desafío vencido o usado.');
    await touchCredential(sql, credential.id, result.signCount);
    const [row] = await sql<{ email: string; idioma: string }[]>`select email, idioma from usuarios where id = ${credential.accountId}`;
    if (row === undefined) throw new ApiError(401, 'passkey_invalida');
    await startSession(c, { id: credential.accountId, email: open(row.email), lang: isLang(row.idioma) ? row.idioma : 'es' }, 'passkey', credential.id);
    const extra = await sql<{ boveda: string }[]>`select boveda from bovedas_extra where credencial_id = ${credential.id} order by creada desc`;
    return c.json({ email: open(row.email), credencial: credential.id, boveda: credential.vault, bovedasExtra: extra.map((r) => r.boveda) });
  });

  // ── Vincular la compu con el celu (docs en la migración 024) ──
  const VINCULO_MINUTOS = 10;
  const sessionWithPasskey = async (c: Context) => {
    const account = await currentAccount(sql, c);
    if (account === null) throw new ApiError(401, 'sesion_requerida');
    if (account.viaPasskey !== true || account.credentialId === null || account.credentialId === undefined) throw new ApiError(403, 'passkey_requerida');
    c.header('cache-control', 'no-store');
    return account as Account & { credentialId: string };
  };
  const vinculoId = (c: Context) => {
    const id = c.req.param('id') ?? '';
    if (!/^[A-Za-z0-9_-]{22}$/.test(id)) throw new ApiError(404, 'vinculo_invalido');
    return id;
  };

  /** La compu (entró por QR y la bóveda no abrió) pide un vínculo. */
  app.post('/api/cuenta/vinculos', async (c) => {
    const account = await sessionWithPasskey(c);
    await sql`delete from vinculos where creado < now() - make_interval(mins => ${VINCULO_MINUTOS})`;
    // Un QR a la vez por passkey: el nuevo reemplaza a los que esperaban.
    await sql`delete from vinculos where credencial_id = ${account.credentialId} and paquete is null`;
    const [{ n } = { n: '0' }] = await sql<{ n: string }[]>`select count(*) as n from vinculos where usuario_id = ${account.id}`;
    if (Number(n) >= 5) throw new ApiError(429, 'demasiados_pedidos');
    const id = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url');
    await sql`insert into vinculos (id, usuario_id, credencial_id) values (${id}, ${account.id}, ${account.credentialId})`;
    return c.json({ id, minutos: VINCULO_MINUTOS }, 201);
  });

  /** El celu (misma cuenta, abrió la bóveda con su passkey) sube la clave maestra cifrada para la compu. */
  app.post('/api/cuenta/vinculos/:id', async (c) => {
    const account = await sessionWithPasskey(c);
    const id = vinculoId(c);
    const { paquete } = await body(c);
    if (typeof paquete !== 'string' || !/^v1(\.[A-Za-z0-9_-]{16,700}){3}$/.test(paquete)) throw new ApiError(400, 'pedido_invalido');
    const rows = await sql`
      update vinculos set paquete = ${paquete}
      where id = ${id} and usuario_id = ${account.id} and paquete is null and creado > now() - make_interval(mins => ${VINCULO_MINUTOS})
      returning id`;
    if (rows.length === 0) throw new ApiError(404, 'vinculo_invalido');
    return c.json({ ok: true });
  });

  /** La compu espera el paquete; al entregarlo, el vínculo se borra. */
  app.get('/api/cuenta/vinculos/:id', async (c) => {
    const account = await sessionWithPasskey(c);
    const id = vinculoId(c);
    const [v] = await sql<{ paquete: string | null; vencido: boolean }[]>`
      select paquete, creado <= now() - make_interval(mins => ${VINCULO_MINUTOS}) as vencido
      from vinculos where id = ${id} and usuario_id = ${account.id} and credencial_id = ${account.credentialId}`;
    if (v === undefined || (v.vencido && v.paquete === null)) throw new ApiError(404, 'vinculo_invalido');
    if (v.paquete === null) return c.json({ paquete: null });
    await sql`delete from vinculos where id = ${id}`;
    return c.json({ paquete: v.paquete });
  });

  /**
   * Otra copia de la bóveda para la passkey de esta sesión: la armó el navegador con las 12
   * palabras y la salida PRF que dio la passkey desde este dispositivo (por QR puede ser otra).
   * Solo cajas cifradas; hasta 3 por passkey (se queda con las últimas).
   */
  app.post('/api/cuenta/boveda-extra', async (c) => {
    const account = await currentAccount(sql, c);
    if (account === null) throw new ApiError(401, 'sesion_requerida');
    if (account.viaPasskey !== true || account.credentialId === null || account.credentialId === undefined) throw new ApiError(403, 'passkey_requerida');
    const { boveda } = await body(c);
    if (typeof boveda !== 'string' || !/^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{40,300}$/.test(boveda)) throw new ApiError(400, 'pedido_invalido');
    const [cred] = await sql<{ boveda: string | null }[]>`select boveda from credenciales where id = ${account.credentialId} and usuario_id = ${account.id}`;
    // Solo passkeys con bóveda (con PRF): sin ella no hay nada que copiar.
    if (cred === undefined || cred.boveda === null) throw new ApiError(409, 'sin_boveda');
    await sql.begin(async (tx) => {
      await tx`insert into bovedas_extra (credencial_id, boveda) values (${account.credentialId as string}, ${boveda}) on conflict do nothing`;
      await tx`delete from bovedas_extra where credencial_id = ${account.credentialId as string}
        and boveda not in (select boveda from bovedas_extra where credencial_id = ${account.credentialId as string} order by creada desc limit 3)`;
    });
    return c.json({ ok: true }, 201);
  });

  /**
   * El navegador cuenta por qué falló la passkey (solo el nombre del error de WebAuthn y el
   * paso), para distinguir en los logs "canceló" de "este teléfono no tiene la passkey".
   */
  app.post('/api/cuenta/diagnostico', async (c) => {
    const ip = deps.clientIp(c);
    if (!challengeLimiter.allowed(ip)) throw new ApiError(429, 'demasiados_pedidos');
    challengeLimiter.record(ip);
    const { paso, error } = await body(c);
    if ((paso !== 'registro' && paso !== 'ingreso') || typeof error !== 'string' || !WEBAUTHN_ERRORS.has(error)) throw new ApiError(400, 'pedido_invalido');
    console.warn(`cuenta: passkey falló en el navegador (${paso}): ${error}`);
    return c.body(null, 204);
  });

  app.post('/api/cuenta/salir', async (c) => {
    await deleteSession(sql, getCookie(c, SESSION_COOKIE));
    deleteCookie(c, SESSION_COOKIE, { path: '/', secure: config.cookieSecure });
    return c.json({ ok: true });
  });

  /** Link de acceso por mail. Siempre responde igual, exista o no la cuenta. */
  app.post('/api/cuenta/link', async (c) => {
    const b = await body(c);
    const email = normalizeEmail(b.email);
    if (email === null) throw new ApiError(400, 'pedido_invalido');
    const ip = deps.clientIp(c);
    if (!mailLimiter.allowed(ip) || !mailLimiter.allowed(email)) throw new ApiError(429, 'demasiados_pedidos');
    mailLimiter.record(ip);
    mailLimiter.record(email);
    const account = await findAccountByEmail(sql, email);
    if (account !== null) {
      const token = await createMailLink(sql, account.id, LINK_MINUTES);
      await config.mailer.send(loginMail(account.email, account.lang, `${config.publicUrl}${landing(b.destino)}#acceso=${token}`));
    }
    return c.json({ ok: true }, 202);
  });

  app.post('/api/cuenta/link/canje', async (c) => {
    const { token } = await body(c);
    const account = typeof token === 'string' ? await redeemMailLink(sql, token) : null;
    if (account === null) throw new ApiError(401, 'link_invalido');
    await startSession(c, account, 'link');
    return c.json({ email: account.email });
  });

  /**
   * ¿Hay una sesión iniciada? Para el menú: responde siempre 200, sin datos de la cuenta. Si es de
   * un admin, lo dice: el ícono de la cuenta le ofrece ir al admin (Claudia, 25/10).
   */
  app.get('/api/cuenta/sesion', async (c) => {
    const account = await currentAccount(sql, c);
    c.header('cache-control', 'no-store');
    if (account === null) return c.json({ abierta: false });
    return c.json({ abierta: true, admin: await isAdmin(sql, deps.adminEmails ?? [], account.email) });
  });

  const featureFlags = async (id: string, b: Awaited<ReturnType<typeof balance>>, charging: boolean, admin: boolean) => {
    const f = await features(sql, id, b, charging, admin);
    return { conIa: f.ia, conTarjeta: f.tarjeta, conSaludo: f.saludo };
  };

  const welcomePending = async (id: string): Promise<boolean> =>
    (await sql<{ p: boolean }[]>`select bienvenida_pendiente as p from usuarios where id = ${id}`)[0]?.p === true;

  /** «Mi plan»: saldo por tipo, plan vigente y si puede crear un regalo más. */
  app.get('/api/cuenta/creditos', async (c) => {
    const account = await currentAccount(sql, c);
    if (account === null) throw new ApiError(401, 'sesion_requerida');
    const [b, charging, admin] = await Promise.all([balance(sql, account.id), chargingActive(sql), isAdmin(sql, deps.adminEmails ?? [], account.email)]);
    const moves = await sql<{ tipo: string; unidad: string; cantidad: number; origen: string; creado: Date }[]>`
      select tipo, unidad, cantidad, origen, creado from movimientos where usuario_id = ${account.id} order by id desc limit 100`;
    return c.json({
      cobroActivo: charging,
      // aj-016: la bienvenida espera a que confirme el mail (segunda cuenta de un navegador).
      bienvenidaPendiente: await welcomePending(account.id),
      email: account.email,
      // Los admins tienen todo activado y libre, para probar (Claudia, 22/10).
      admin,
      puedeRegalar: canGive(b, charging, undefined, admin),
      conPlan: hasPlanFeatures(b, charging, admin),
      // Cada servicio por separado: lo gratis puede incluir algunos (Claudia, 23/10).
      ...(await featureFlags(account.id, b, charging, admin)),
      regalos: { bienvenida: b.welcome, pagos: b.paid, porOcasion: b.giftsByOccasion },
      listas: { cumple: b.birthdayLists, otras: b.otherLists, porOcasion: b.listsByOccasion },
      plan: b.plan === null ? null : { tipo: b.plan.type, hasta: b.plan.until?.toISOString() ?? null, regalosQuedan: b.plan.giftsLeft, listas: b.plan.lists },
      movimientos: moves.map((m) => ({ tipo: m.tipo, unidad: m.unidad, cantidad: m.cantidad, origen: m.origen, fecha: m.creado.toISOString() })),
    });
  });

  /**
   * Recupero avanzado: la clave pública de la billetera del que regala, cifrada en su navegador
   * con una clave que sale de su clave maestra (docs/derivacion.md, sección 10). El servidor la
   * guarda y la devuelve, pero no la puede leer. null vuelve al modo común (regalos nuevos).
   */
  app.get('/api/cuenta/recupero', async (c) => {
    const account = await currentAccount(sql, c);
    if (account === null) throw new ApiError(401, 'sesion_requerida');
    return c.json({ recupero: await accountRecoveryKey(sql, account.id) });
  });
  app.post('/api/cuenta/recupero', async (c) => {
    const account = await currentAccount(sql, c);
    if (account === null) throw new ApiError(401, 'sesion_requerida');
    if (!deps.advancedRecovery) throw new ApiError(403, 'avanzado_no_habilitado');
    const { recupero } = await body(c);
    if (recupero !== null && (typeof recupero !== 'string' || !/^r1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{40,400}$/.test(recupero))) throw new ApiError(400, 'pedido_invalido');
    await setAccountRecoveryKey(sql, account.id, recupero);
    return c.json({ ok: true });
  });

  /** El panel: cuenta, passkeys y regalos con su estado (calculado desde la cadena). */
  app.get('/api/cuenta', async (c) => {
    const account = await currentAccount(sql, c);
    if (account === null) throw new ApiError(401, 'sesion_requerida');
    // La cotización de hoy, para mostrar cuánto vale cada regalo (si no responde, no se muestra).
    const [credentials, gifts, next, usdNow, arsNow] = await Promise.all([
      accountCredentials(sql, account.id),
      accountGifts(sql, account.id),
      nextGiftIndex(sql, account.id),
      deps.price?.btcUsd().catch(() => null) ?? null,
      deps.arsPrice?.btcArs().then((q) => q.price).catch(() => null) ?? null,
    ]);
    const [{ lista } = { lista: null }] = await sql<{ lista: string | null }[]>`select lista_regalos as lista from usuarios where id = ${account.id}`;
    return c.json({
      email: account.email,
      idioma: account.lang,
      credenciales: credentials,
      proximoIndice: next,
      cotizacion: { usdPorBtc: usdNow, arsPorBtc: arsNow },
      // Etapa D: la lista de regalos cifrada con la clave maestra (los ya desvinculados).
      lista,
      bienvenidaPendiente: await welcomePending(account.id),
      regalos: await panelGifts(chain, gifts),
    });
  });

  /**
   * Estado de los regalos de la lista cifrada (etapa D, 08/11/2026). Sin sesión: el navegador lo
   * pide sin cookies, así el servidor no sabe de qué cuenta son. Devuelve lo mismo que «Mis
   * regalos» para cada id (el texto de la tarjeta va cifrado).
   */
  app.post('/api/regalos/estado', async (c) => {
    const b = ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    const ids = b.ids;
    if (!Array.isArray(ids) || ids.length > 300 || !ids.every((id) => typeof id === 'string' && /^[A-Za-z0-9_-]{22}$/.test(id))) throw new ApiError(400, 'pedido_invalido');
    const gifts = await giftsByIds(sql, [...new Set(ids as string[])]);
    return c.json({ regalos: await panelGifts(chain, gifts.filter((g) => g.to === null)) });
  });

  /** Guarda la lista cifrada de regalos de la cuenta (la arma y la cifra el navegador). */
  app.put('/api/cuenta/lista', async (c) => {
    const account = await currentAccount(sql, c);
    if (account === null) throw new ApiError(401, 'sesion_requerida');
    const b = ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    if (typeof b.lista !== 'string' || !isSealedGiftList(b.lista) || b.lista.length > 300_000) throw new ApiError(400, 'pedido_invalido');
    await sql`update usuarios set lista_regalos = ${b.lista} where id = ${account.id}`;
    return c.json({ ok: true });
  });

  /**
   * Cuántos regalos sin abrir vio el navegador (para el aviso genérico por mail, sin saber cuáles).
   * Si el número cambia, vuelve a contar el plazo de «2 meses sin cambios».
   */
  app.post('/api/cuenta/pendientes', async (c) => {
    const account = await currentAccount(sql, c);
    if (account === null) throw new ApiError(401, 'sesion_requerida');
    const b = ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    if (typeof b.n !== 'number' || !Number.isInteger(b.n) || b.n < 0 || b.n > 100_000) throw new ApiError(400, 'pedido_invalido');
    await sql`
      update usuarios set pendientes = ${b.n},
        pendientes_desde = case when pendientes = ${b.n} and pendientes_desde is not null then pendientes_desde else now() end
      where id = ${account.id}`;
    return c.json({ ok: true });
  });

  /**
   * Desvincular regalos de la cuenta (etapa D): el navegador ya los guardó en la lista cifrada.
   * Solo los que ya resolvieron su crédito, tienen la tarjeta cifrada y llegan con su llave.
   */
  app.post('/api/cuenta/regalos/desvincular', async (c) => {
    const account = await currentAccount(sql, c);
    if (account === null) throw new ApiError(401, 'sesion_requerida');
    const b = ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    const items = b.regalos;
    if (!Array.isArray(items) || items.length > 300) throw new ApiError(400, 'pedido_invalido');
    const parsed = items.map((it: { id?: unknown; llave?: unknown }) => {
      if (typeof it?.id !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(it.id) || typeof it.llave !== 'string' || !EDIT_KEY.test(it.llave)) throw new ApiError(400, 'pedido_invalido');
      return { id: it.id, key: it.llave };
    });
    return c.json({ desvinculados: await unlinkGifts(sql, account.id, parsed) });
  });

  /** Devolver el crédito de un regalo recuperado sin abrir, ya desvinculado (lo pide el panel). */
  app.post('/api/cuenta/regalos/:id/devolucion', async (c) => {
    const account = await currentAccount(sql, c);
    if (account === null) throw new ApiError(401, 'sesion_requerida');
    const key = editKeyFrom(await c.req.json().catch(() => null));
    if (key === null) throw new ApiError(400, 'pedido_invalido');
    return c.json({ devuelto: await refundUnlinked(sql, account.id, c.req.param('id'), key) });
  });

  /**
   * Guardar la tarjeta cifrada con el link (08/11/2026): al crear el regalo ya va cifrada; los de
   * antes se cifran desde «Mis regalos», y al editar el mensaje se vuelve a cifrar. Solo el regalo
   * propio. Pasar a cifrada se puede siempre; cambiar una ya cifrada, solo mientras no se abrió.
   * Deja en blanco para quién, de quién y el mensaje en claro.
   */
  /**
   * Que el regalo sea de quien pide: vinculado a su sesión o, ya desvinculado, con la llave de
   * edición (etapa D). Devuelve la llave si vino.
   */
  async function requireOwner(c: Context, id: string, b: Record<string, unknown>): Promise<string | null> {
    const key = editKeyFrom(b);
    const account = await currentAccount(sql, c);
    if (account === null && key === null) throw new ApiError(401, 'sesion_requerida');
    if (!(await ownsGift(sql, account?.id ?? null, id, key))) throw new ApiError(404, 'no_encontrado');
    return key;
  }

  app.post('/api/cuenta/regalos/:id/tarjeta', async (c) => {
    const b = ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    if (typeof b.tarjeta !== 'string' || !isSealedCard(b.tarjeta) || b.tarjeta.length > 3000) throw new ApiError(400, 'pedido_invalido');
    const id = c.req.param('id');
    await requireOwner(c, id, b);
    const [g] = await sql<{ reclamo_txid: string | null; tarjeta: string | null }[]>`
      select reclamo_txid, tarjeta from regalos where id = ${id}`;
    if (g === undefined) throw new ApiError(404, 'no_encontrado');
    if (g.tarjeta !== null && (g.reclamo_txid !== null || (await pendingFor(sql, id)) !== null)) throw new ApiError(409, 'regalo_abierto');
    await sql`update regalos set tarjeta = ${b.tarjeta}, para = null, de = null, mensaje = '' where id = ${id}`;
    return c.json({ ok: true });
  });

  /**
   * Editar el mensaje o si se muestra cuánto vale (Claudia, 04/11/2026), desde «Mis regalos»: solo
   * los regalos propios y mientras no se hayan abierto. Quien recibe lo ve al abrir el link.
   */
  app.post('/api/cuenta/regalos/:id/editar', async (c) => {
    const b = ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    await requireOwner(c, c.req.param('id'), b);
    const message = b.mensaje === undefined ? undefined : (text(b.mensaje, LIMITS.message, false) ?? '');
    if (b.mostrarValor !== undefined && typeof b.mostrarValor !== 'boolean') throw new ApiError(400, 'pedido_invalido');
    const showValue = b.mostrarValor as boolean | undefined;
    if (message === undefined && showValue === undefined) throw new ApiError(400, 'pedido_invalido');
    const [g] = await sql<{ reclamo_txid: string | null; mensaje: string; mostrar_valor: boolean }[]>`
      select reclamo_txid, mensaje, mostrar_valor from regalos where id = ${c.req.param('id')}`;
    if (g === undefined) throw new ApiError(404, 'no_encontrado');
    if (g.reclamo_txid !== null || (await pendingFor(sql, c.req.param('id'))) !== null) throw new ApiError(409, 'regalo_abierto');
    await sql`
      update regalos set mensaje = ${message ?? g.mensaje}, mostrar_valor = ${showValue ?? g.mostrar_valor}
      where id = ${c.req.param('id')}`;
    return c.json({ mensaje: message ?? g.mensaje, mostrarValor: showValue ?? g.mostrar_valor });
  });

  /**
   * Rehacer la imagen para compartir el link (Claudia, 04/11/2026): cuando cambia el diseño, el
   * navegador de quien armó el regalo la vuelve a dibujar y la sube. Solo regalos propios.
   */
  app.post('/api/cuenta/regalos/:id/vista', async (c) => {
    const b = ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    const data = parsePreview(b.vista);
    const id = c.req.param('id');
    await requireOwner(c, id, b);
    await sql`
      insert into vistas (regalo_id, datos) values (${id}, ${Buffer.from(data)})
      on conflict (regalo_id) do update set datos = excluded.datos, creada = now()`;
    return c.json({ ok: true });
  });

  /**
   * Descartar un regalo que nunca se pagó (Claudia, 28/10/2026): deja de verse en «Mis regalos» y
   * de contar para el tope diario. Solo si su dirección no tiene ningún movimiento, ni sin confirmar.
   */
  app.post('/api/cuenta/regalos/:id/descartar', async (c) => {
    const b = ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    const key = await requireOwner(c, c.req.param('id'), b);
    const [g] = await sql<{ direccion: string; descartado: Date | null; reclamo_txid: string | null }[]>`
      select direccion, descartado, reclamo_txid from regalos where id = ${c.req.param('id')}`;
    if (g === undefined) throw new ApiError(404, 'no_encontrado');
    if (g.descartado !== null) return c.json({ ok: true });
    const stats = await chain.addressStats(g.direccion);
    if (g.reclamo_txid !== null || stats.txCount > 0 || stats.mempoolFunded > 0n || stats.confirmedFunded > 0n) throw new ApiError(409, 'regalo_con_fondos');
    await sql`update regalos set descartado = now() where id = ${c.req.param('id')} and descartado is null`;
    // Deja de contar para el tope diario (vinculado: por su id; desvinculado: por la referencia ciega).
    await sql`delete from topes_diarios where ref = ${c.req.param('id')} or ref = ${key === null ? '' : unlinkedRef(key, 'tope')}`;
    return c.json({ ok: true });
  });
}
