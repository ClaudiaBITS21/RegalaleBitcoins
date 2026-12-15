import type { Context, Hono } from 'hono';
import { currentAccount } from './accountRoutes.ts';
import { isAdmin } from './admins.ts';
import type { Account } from './accounts.ts';
import type postgres from 'postgres';
import type { Sql } from './db.ts';
import { ApiError } from './errors.ts';
import { parsePreview } from './share.ts';
import { mailHash, open, seal } from './secreto.ts';

// Cupones (handoff 2026-10-21, «cupones»; combinados desde el handoff del 6/12/2026). Un cupón da
// un descuento en planes, regalos gratis y listas gratis, en cualquier combinación. Uno por compra
// y una vez por cuenta en cada gestión: los créditos (regalos y listas) se toman una vez, al
// canjear en «Mi plan» o al comprar con el cupón, y el descuento se usa una vez, en una compra.
// Usar una no gasta la otra. La vigencia vale para las dos. Los créditos de un cupón no vencen
// (Rodolfo, 21/10) y, si tienen ocasiones, solo sirven para regalos de alguna de ellas. Crear, pausar o reactivar exige passkey y queda en
// registro_admin.

type Tx = Sql | postgres.TransactionSql;

/** Ocasiones que puede tener un cupón (las del handoff); null = cualquiera. */
export const COUPON_OCCASIONS = ['navidad', 'reyes', 'dianino', 'cumple', 'bautismo', 'casamiento', 'babyshower', 'diamadre', 'diapadre'] as const;
/** Productos en los que puede valer el descuento. */
export const COUPON_PRODUCTS = ['pack10', 'pack10_lista', 'anual', 'fundador'] as const;
/** Un uso reservado por un pago dura lo mismo que el lugar de Genesis. */
const RESERVE_DAYS = 1;

export interface Coupon {
  readonly codigo: string;
  /** Quien lo promueve (un medio, una empresa): con el logo, la franja «Te invita…» (6/12/2026). */
  readonly socio: string | null;
  /** El sitio de quien lo promueve (https): el nombre y el logo de la franja llevan ahí. */
  readonly socio_link: string | null;
  readonly descuento: number | null;
  readonly productos: string[];
  readonly da_regalos: number | null;
  readonly da_listas: number | null;
  /** Ocasiones del catálogo, ordenadas; vacío = cualquiera. */
  readonly ocasiones: string[];
  readonly desde: Date;
  readonly hasta: Date | null;
  readonly max_usos: number;
  readonly activo: boolean;
  readonly nota: string;
  readonly creado_por: string;
  readonly creado: Date;
  /** Solo lo usa la cuenta con este mail (en minúsculas); null = cualquiera. */
  readonly email: string | null;
  readonly lote: string | null;
  /** El link corto: regalalebitcoin.com/c/K7M2P (5 caracteres, migración 030). */
  readonly corto: string;
  /** De dónde salió: del admin o del conector de In House (migración 054). */
  readonly origen: 'admin' | 'conector';
}

/** Letras y números, 4 a 24 (los de lote llevan prefijo y 8 al azar), sin distinguir mayúsculas. */
export function normalizeCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const code = input.trim().toUpperCase();
  return /^[A-Z0-9]{4,24}$/.test(code) ? code : null;
}

/** El código del link corto, en mayúsculas; null si no tiene la forma (5 del alfabeto sin 0/O/1/I/L). */
export function normalizeShortCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const code = input.trim().toUpperCase();
  return /^[A-HJKMNP-Z2-9]{5}$/.test(code) ? code : null;
}

/** Un mail razonable, en minúsculas; null si no parece un mail. */
export function normalizeEmail(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const email = input.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[a-z]{2,}$/.test(email) ? email : null;
}

/** Sin letras ni números que se confundan (I, O, 0, 1) al dictar o copiar a mano. */
const RANDOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Parte al azar de un código de lote: 8 caracteres (40 bits), con crypto.getRandomValues. */
export function randomCodePart(length = 8): string {
  let out = '';
  while (out.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(length * 2));
    // 256 es múltiplo de 32: cada byte da un carácter sin sesgo.
    for (const b of bytes) if (out.length < length) out += RANDOM_ALPHABET[b % RANDOM_ALPHABET.length];
  }
  return out;
}

/** Lo que cuesta un producto con el descuento: se redondea hacia abajo lo descontado. */
export function discounted(price: bigint, percent: number): { sats: bigint; resigned: bigint } {
  const resigned = (price * BigInt(percent)) / 100n;
  return { sats: price - resigned, resigned };
}

/** Las dos gestiones de un cupón: tomar los créditos y usar el descuento. */
export type CouponUse = 'creditos' | 'descuento';

/** ¿Trae regalos o listas gratis? */
export const hasCredits = (c: Pick<Coupon, 'da_regalos' | 'da_listas'>): boolean => c.da_regalos !== null || c.da_listas !== null;

/**
 * Usos que cuentan para el máximo: personas (cuentas) con algún uso confirmado o reservado vigente.
 * Una cuenta que hizo las dos gestiones ocupa un solo lugar.
 */
async function usesTaken(tx: Tx, code: string): Promise<number> {
  const [r] = await tx<{ n: string }[]>`
    select count(distinct usuario_id) as n from cupon_usos
    where cupon = ${code} and (estado = 'usado' or (estado = 'reservado' and creado > now() - make_interval(days => ${RESERVE_DAYS})))`;
  return Number(r?.n ?? 0);
}

/** Qué gestiones del cupón ya hizo la cuenta (usos confirmados o reservados). */
export async function usesOf(tx: Tx, code: string, accountId: string): Promise<Set<CouponUse>> {
  const rows = await tx<{ tipo: CouponUse }[]>`select tipo from cupon_usos where cupon = ${code} and usuario_id = ${accountId} and estado <> 'liberado'`;
  return new Set(rows.map((r) => r.tipo));
}

/** Qué le queda del cupón a una cuenta: las gestiones que trae y que todavía no hizo. */
export const leftFor = (c: Coupon, done: ReadonlySet<CouponUse>) => ({
  creditos: hasCredits(c) && !done.has('creditos'),
  descuento: c.descuento !== null && !done.has('descuento'),
});

/**
 * Busca el cupón y controla que se pueda usar ahora en esta cuenta para la gestión pedida (sin
 * gestión: para alguna de las que trae). Libera antes las reservas vencidas de pagos que no se
 * confirmaron. Toma un candado por cupón: dos usos simultáneos no pasan el máximo.
 */
export async function usableCoupon(tx: Tx, code: string, accountId: string, tipo?: CouponUse): Promise<Coupon> {
  await tx`select pg_advisory_xact_lock(hashtext(${`cupon:${code}`}))`;
  await tx`
    update cupon_usos set estado = 'liberado'
    where cupon = ${code} and estado = 'reservado' and creado <= now() - make_interval(days => ${RESERVE_DAYS})
      and (pago_id is null or pago_id not in (select id from pagos where estado = 'confirmado'))`;
  const [c] = await tx<Coupon[]>`select * from cupones where codigo = ${code}`;
  if (c === undefined || !c.activo) throw new ApiError(404, 'cupon_invalido');
  if (c.email !== null) {
    // Los dos mails están sellados (secreto.ts): se comparan abiertos.
    const [me] = await tx<{ email: string }[]>`select email from usuarios where id = ${accountId}`;
    if (me === undefined || open(me.email).toLowerCase() !== open(c.email)) throw new ApiError(403, 'cupon_de_otra_cuenta');
  }
  const now = Date.now();
  if (c.desde.getTime() > now) throw new ApiError(409, 'cupon_no_empezo');
  if (c.hasta !== null && c.hasta.getTime() <= now) throw new ApiError(409, 'cupon_vencido');
  const done = await usesOf(tx, code, accountId);
  const left = leftFor(c, done);
  if (tipo === 'creditos' && hasCredits(c) && !left.creditos) throw new ApiError(409, 'cupon_creditos_usados');
  if (tipo === 'descuento' && c.descuento !== null && !left.descuento) throw new ApiError(409, 'cupon_descuento_usado');
  if (tipo === undefined && !left.creditos && !left.descuento) throw new ApiError(409, 'cupon_usado');
  // Una cuenta que ya ocupa un lugar (por la otra gestión) no ocupa otro.
  if (done.size === 0 && (await usesTaken(tx, code)) >= c.max_usos) throw new ApiError(409, 'cupon_agotado');
  return c;
}

/** El descuento del cupón para un producto, o el error si no vale ahí. */
export function couponDiscount(c: Coupon, product: string): number {
  if (c.descuento === null) throw new ApiError(409, 'cupon_es_de_canje');
  if (c.productos.length > 0 && !c.productos.includes(product)) throw new ApiError(409, 'cupon_no_aplica');
  return c.descuento;
}

/** Las ocasiones de un crédito, como se guardan en movimientos: «navidad,reyes»; null = cualquiera. */
export const occasionKey = (ocasiones: readonly string[]): string | null => (ocasiones.length === 0 ? null : [...new Set(ocasiones)].sort().join(','));

/** Acredita los regalos y las listas gratis del cupón (los que traiga), con sus ocasiones. */
export async function grantCouponCredits(tx: Tx, c: Coupon, accountId: string): Promise<void> {
  for (const [unidad, cantidad] of [['regalo', c.da_regalos], ['lista_otras', c.da_listas]] as const) {
    if (cantidad === null) continue;
    await tx`
      insert into movimientos (usuario_id, tipo, unidad, cantidad, origen, referencia, ocasion)
      values (${accountId}, 'otorgamiento', ${unidad}, ${cantidad}, 'codigo', ${c.codigo}, ${occasionKey(c.ocasiones)})`;
  }
}

/** Registra el uso «créditos» de la cuenta y acredita. Si ya lo tenía, no hace nada. */
export async function takeCouponCredits(tx: Tx, c: Coupon, accountId: string): Promise<boolean> {
  if (!hasCredits(c)) return false;
  const rows = await tx`
    insert into cupon_usos (cupon, usuario_id, estado, usado, tipo) values (${c.codigo}, ${accountId}, 'usado', now(), 'creditos')
    on conflict (cupon, usuario_id, tipo) where estado <> 'liberado' do nothing returning id`;
  if (rows.length === 0) return false;
  await grantCouponCredits(tx, c, accountId);
  return true;
}

/**
 * Al confirmarse un pago con cupón: el uso «descuento» reservado pasa a usado (aunque el cupón haya
 * vencido en el medio: el pago se creó con el cupón vigente). Los créditos se acreditan al crear el
 * pago; como respaldo, para los pagos creados antes de los cupones combinados, si la cuenta todavía
 * no tomó los créditos del cupón, se toman acá.
 */
export async function confirmCouponUse(tx: Tx, paymentId: string): Promise<void> {
  const [u] = await tx<{ cupon: string; usuario_id: string }[]>`
    update cupon_usos u set estado = 'usado', usado = now()
    where u.pago_id = ${paymentId} and u.estado <> 'usado'
      and not exists (select 1 from cupon_usos o where o.cupon = u.cupon and o.usuario_id = u.usuario_id and o.tipo = u.tipo and o.id <> u.id and o.estado <> 'liberado')
    returning u.cupon, u.usuario_id`;
  if (u === undefined) return;
  const [c] = await tx<Coupon[]>`select * from cupones where codigo = ${u.cupon}`;
  if (c !== undefined) await takeCouponCredits(tx, c, u.usuario_id);
}

/**
 * Un cupón que se puede mostrar en público (activo, sin vencer, con usos), por su código o su link
 * corto. Uno que todavía no empezó también se muestra, con su fecha de inicio (el de un evento se
 * comparte antes, Claudia 25/10); usarlo antes de esa fecha no se puede. El error dice por qué no.
 */
export async function shownCoupon(sql: Sql, by: { codigo: string } | { corto: string }): Promise<Coupon> {
  const [k] = 'codigo' in by ? await sql<Coupon[]>`select * from cupones where codigo = ${by.codigo}` : await sql<Coupon[]>`select * from cupones where corto = ${by.corto}`;
  const now = Date.now();
  if (k === undefined || !k.activo || (k.hasta !== null && k.hasta.getTime() <= now)) throw new ApiError(404, 'cupon_invalido');
  if ((await usesTaken(sql, k.codigo)) >= k.max_usos) throw new ApiError(409, 'cupon_agotado');
  return k;
}

export const LOGO_MAX_BYTES = 300_000;

/** El logo de quien promueve un cupón: solo PNG (lo arma el navegador del admin), hasta 300 KB. */
/**
 * El link al sitio de quien promueve un cupón: opcional, solo https y una dirección válida (sin
 * usuario ni clave). null si no vino; 400 si vino mal.
 */
export function partnerLinkOf(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw new ApiError(400, 'pedido_invalido');
  if (value.trim() === '') return null;
  try {
    const u = new URL(value.trim());
    if (u.protocol !== 'https:' || u.href.length > 300 || u.username !== '' || u.password !== '') throw new Error('link');
    return u.href;
  } catch {
    throw new ApiError(400, 'pedido_invalido');
  }
}

/**
 * La oferta estándar para medios (handoff 14/12/2026): qué da el cupón de un medio, para cuántas
 * cuentas y cuántos días desde que se crea. La edita un admin en /cupones; la usan la página de
 * propuesta (/medios) mientras el medio no tiene cupón y la hoja «Cupón para un medio».
 */
export interface MediaOffer {
  readonly descuento: number | null;
  readonly productos: readonly string[];
  readonly da: { readonly regalos: number | null; readonly listas: number | null; readonly ocasiones: readonly string[] } | null;
  readonly maxUsos: number;
  readonly dias: number;
}
/** El cupón del influencer de un medio: el pack Node (10 regalos y 1 lista) al 100 %. */
export const MEDIA_INFLUENCER_PRODUCT = 'pack10_lista';
/** De entrada (Rodolfo, 14/12/2026): 1 Lista, 50 cuentas, 30 días. */
export const MEDIA_OFFER_DEFAULT: MediaOffer = { descuento: null, productos: [], da: { regalos: null, listas: 1, ocasiones: [] }, maxUsos: 50, dias: 30 };

export async function mediaOffer(sql: Sql): Promise<MediaOffer> {
  const [r] = await sql<{ valor: string }[]>`select valor from ajustes where clave = 'oferta_medios'`;
  if (r === undefined) return MEDIA_OFFER_DEFAULT;
  try {
    return { ...MEDIA_OFFER_DEFAULT, ...(JSON.parse(r.valor) as Partial<MediaOffer>) };
  } catch {
    return MEDIA_OFFER_DEFAULT;
  }
}

export function parseLogo(value: unknown): Uint8Array {
  if (typeof value !== 'string' || value.length > Math.ceil(LOGO_MAX_BYTES / 3) * 4 + 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    throw new ApiError(400, 'pedido_invalido');
  }
  const data = new Uint8Array(Buffer.from(value, 'base64'));
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (data.length < 100 || data.length > LOGO_MAX_BYTES || png.some((b, i) => data[i] !== b)) throw new ApiError(400, 'pedido_invalido');
  return data;
}

/**
 * Los créditos que da un cupón, del pedido del admin: `{ regalos, listas, ocasiones }`. Acepta
 * también la forma de antes, `{ unidad, cantidad, ocasion }`, mientras la web vieja siga publicada.
 */
export function creditsOf(da: Record<string, unknown>): { regalos: number | null; listas: number | null; ocasiones: string[] } {
  const count = (v: unknown): number | null => {
    if (v === null || v === undefined || v === 0) return null;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > 1000) throw new ApiError(400, 'pedido_invalido');
    return v;
  };
  const occasions = (v: unknown): string[] => {
    if (v === null || v === undefined) return [];
    if (!Array.isArray(v) || v.length > COUPON_OCCASIONS.length || !v.every((o) => (COUPON_OCCASIONS as readonly unknown[]).includes(o))) throw new ApiError(400, 'pedido_invalido');
    return [...new Set(v as string[])].sort();
  };
  if ('unidad' in da) {
    if (da.unidad !== 'regalo' && da.unidad !== 'lista_otras') throw new ApiError(400, 'pedido_invalido');
    const n = count(da.cantidad);
    if (n === null) throw new ApiError(400, 'pedido_invalido');
    const ocasiones = occasions(da.ocasion === null || da.ocasion === undefined ? [] : [da.ocasion]);
    return da.unidad === 'regalo' ? { regalos: n, listas: null, ocasiones } : { regalos: null, listas: n, ocasiones };
  }
  const regalos = count(da.regalos);
  const listas = count(da.listas);
  const ocasiones = occasions(da.ocasiones);
  if (ocasiones.length > 0 && regalos === null && listas === null) throw new ApiError(400, 'pedido_invalido');
  return { regalos, listas, ocasiones };
}

/** Idiomas en que se puede compartir un cupón (la imagen y el texto de la vista previa). */
export const COUPON_LANGS = ['es', 'en', 'pt', 'it'] as const;
export type CouponLang = (typeof COUPON_LANGS)[number];
/** El idioma pedido en el link (?l=en, ?l=es-tu…); castellano si no viene o no se conoce. */
export const couponLang = (v: unknown): CouponLang => {
  const l = typeof v === 'string' ? v.slice(0, 2) : '';
  return (COUPON_LANGS as readonly string[]).includes(l) ? (l as CouponLang) : 'es';
};

/**
 * La imagen del cupón para la vista previa del link, si el admin ya la subió: la del idioma
 * pedido y, si no está, la de castellano. `version` (segundos) va en la URL para los cachés.
 */
export async function findCouponPreview(sql: Sql, code: string, lang: CouponLang = 'es'): Promise<{ data: Uint8Array; lang: CouponLang; version: number } | null> {
  const rows = await sql<{ datos: Buffer; idioma: CouponLang; creada: Date }[]>`
    select datos, idioma, creada from cupones_vistas where codigo = ${code} and idioma in (${lang}, 'es')
    order by (idioma = ${lang}) desc limit 1`;
  const r = rows[0];
  return r === undefined ? null : { data: new Uint8Array(r.datos), lang: r.idioma, version: Math.floor(r.creada.getTime() / 1000) };
}

export const couponView = (c: Coupon) => ({
  codigo: c.codigo,
  descuento: c.descuento,
  productos: c.productos,
  da: hasCredits(c) ? { regalos: c.da_regalos, listas: c.da_listas, ocasiones: c.ocasiones } : null,
});

export function registerCouponRoutes(app: Hono, deps: { sql: Sql; adminEmails: readonly string[]; publicUrl: string }): void {
  const { sql, adminEmails, publicUrl } = deps;

  const signedIn = async (c: Context): Promise<Account> => {
    const account = await currentAccount(sql, c);
    if (account === null) throw new ApiError(401, 'sesion_requerida');
    return account;
  };
  const admin = async (c: Context, passkey: boolean): Promise<Account> => {
    const account = await signedIn(c);
    if (!(await isAdmin(sql, adminEmails, account.email))) throw new ApiError(404, 'no_encontrado');
    if (passkey && account.viaPasskey !== true) throw new ApiError(403, 'passkey_requerida');
    c.header('cache-control', 'no-store');
    return account;
  };
  const body = async (c: Context) => ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const codeOf = (input: unknown): string => {
    const code = normalizeCode(input);
    if (code === null) throw new ApiError(404, 'cupon_invalido');
    return code;
  };

  /**
   * La página de invitación (/invitacion/CODIGO), sin cuenta: qué da el código, si todavía sirve.
   * No dice para qué mail es.
   */
  app.get('/api/invitacion/:codigo', async (c) => {
    const k = await shownCoupon(sql, { codigo: codeOf(c.req.param('codigo')) });
    c.header('cache-control', 'no-store');
    const [logo] = await sql`select 1 from cupones_logos where codigo = ${k.codigo}`;
    // corto, socio y conLogo: para la franja «Te invita…» de quien entró por este código.
    return c.json({ ...couponView(k), corto: k.corto, desde: k.desde.toISOString(), paraUnMail: k.email !== null, socio: k.socio, socioLink: k.socio_link, conLogo: logo !== undefined });
  });

  /**
   * El link corto (/c/K7M2P): el cupón con su código (para dejarlo cargado en la compra) y hasta
   * cuándo vale. Tampoco dice para qué mail es.
   */
  app.get('/api/c/:corto', async (c) => {
    const corto = normalizeShortCode(c.req.param('corto'));
    if (corto === null) throw new ApiError(404, 'cupon_invalido');
    const k = await shownCoupon(sql, { corto });
    c.header('cache-control', 'no-store');
    const [logo] = await sql`select 1 from cupones_logos where codigo = ${k.codigo}`;
    return c.json({ ...couponView(k), corto: k.corto, desde: k.desde.toISOString(), hasta: k.hasta?.toISOString() ?? null, paraUnMail: k.email !== null, conLogo: logo !== undefined, socio: k.socio, socioLink: k.socio_link });
  });

  /**
   * La página de propuesta para un medio (/medios/CODIGO, encargo del 6/12/2026): qué da su cupón,
   * para cuántas cuentas y hasta cuándo, y si tiene su logo. Solo lee: abrirla no cuenta como uso.
   * Un código que no existe, que no está activo o que es para un mail: 404 (la página muestra la
   * oferta estándar).
   */
  /** La oferta estándar para medios: la página de propuesta la muestra mientras el medio no tiene cupón. */
  app.get('/api/medios-oferta', async (c) => {
    c.header('cache-control', 'public, max-age=300');
    return c.json(await mediaOffer(sql));
  });

  app.get('/api/medios/:codigo', async (c) => {
    const code = normalizeCode(c.req.param('codigo'));
    const [k] = code === null ? [] : await sql<Coupon[]>`select * from cupones where codigo = ${code}`;
    if (k === undefined || !k.activo || k.email !== null || (k.hasta !== null && k.hasta.getTime() <= Date.now())) throw new ApiError(404, 'cupon_invalido');
    const [logo] = await sql`select 1 from cupones_logos where codigo = ${k.codigo}`;
    c.header('cache-control', 'no-store');
    const v = couponView(k);
    return c.json({ codigo: k.codigo, corto: k.corto, descuento: v.descuento, productos: v.productos, da: v.da, hasta: k.hasta?.toISOString() ?? null, maxUsos: k.max_usos, conLogo: logo !== undefined });
  });

  /** El logo de quien promueve el cupón (PNG con transparencia). */
  app.get('/api/c/:corto/logo.png', async (c) => {
    const corto = normalizeShortCode(c.req.param('corto'));
    const [r] = corto === null ? [] : await sql<{ datos: Buffer }[]>`select l.datos from cupones_logos l join cupones k on k.codigo = l.codigo where k.corto = ${corto}`;
    if (r === undefined) throw new ApiError(404, 'no_encontrado');
    return c.body(new Uint8Array(r.datos) as Uint8Array<ArrayBuffer>, 200, {
      'content-type': 'image/png',
      'cache-control': 'public, max-age=300',
      'content-security-policy': "default-src 'none'; sandbox",
      'content-disposition': 'inline',
    });
  });

  app.get('/api/c/:corto/vista.jpg', async (c) => {
    const corto = normalizeShortCode(c.req.param('corto'));
    const [k] = corto === null ? [] : await sql<{ codigo: string }[]>`select codigo from cupones where corto = ${corto}`;
    const found = k === undefined ? null : await findCouponPreview(sql, k.codigo, couponLang(c.req.query('l')));
    if (found === null) return c.redirect(`${publicUrl}/og.jpg`, 302);
    // Se puede volver a subir (si cambian las condiciones): sin immutable.
    return c.body(found.data as Uint8Array<ArrayBuffer>, 200, {
      'content-type': 'image/jpeg',
      'cache-control': 'public, max-age=3600',
      'content-security-policy': "default-src 'none'; sandbox",
      'content-disposition': 'inline',
    });
  });

  /** Ver qué da un cupón antes de usarlo (con un producto: el precio con el descuento). */
  app.post('/api/cuenta/cupon/ver', async (c) => {
    const account = await signedIn(c);
    const b = await body(c);
    const code = codeOf(b.codigo);
    return sql.begin(async (tx) => {
      const coupon = await usableCoupon(tx, code, account.id, typeof b.producto === 'string' ? 'descuento' : undefined);
      const quedan = leftFor(coupon, await usesOf(tx, code, account.id));
      if (typeof b.producto !== 'string') return c.json({ ...couponView(coupon), quedan });
      const percent = couponDiscount(coupon, b.producto);
      const [p] = await tx<{ precio_sats: string }[]>`select precio_sats from productos where codigo = ${b.producto} and activo`;
      if (p === undefined) throw new ApiError(422, 'producto_invalido');
      const { sats } = discounted(BigInt(p.precio_sats), percent);
      return c.json({ ...couponView(coupon), quedan, precioOriginal: p.precio_sats, precio: sats.toString() });
    });
  });

  /**
   * Canjear en «Mi plan» los regalos o listas gratis de un cupón. Si además trae descuento, el
   * descuento queda para una compra (es otra gestión).
   */
  app.post('/api/cuenta/cupon', async (c) => {
    const account = await signedIn(c);
    const code = codeOf((await body(c)).codigo);
    const result = await sql.begin(async (tx) => {
      const found = await usableCoupon(tx, code, account.id, 'creditos');
      // Un cupón de solo descuento se usa al comprar.
      if (!hasCredits(found)) throw new ApiError(409, 'cupon_es_de_compra');
      await takeCouponCredits(tx, found, account.id);
      return { coupon: found, quedan: leftFor(found, await usesOf(tx, code, account.id)) };
    });
    return c.json({ ...couponView(result.coupon), quedan: result.quedan, hasta: result.coupon.hasta?.toISOString() ?? null }, 201);
  });

  // ── Admin ──

  app.get('/api/admin/cupones', async (c) => {
    await admin(c, false);
    const rows = await sql<(Coupon & { con_vista: boolean; vista_creada: Date | null; vistas: Record<string, string> | null; con_logo: boolean })[]>`
      select k.*, exists (select 1 from cupones_vistas v where v.codigo = k.codigo and v.idioma = 'es') as con_vista,
             (select v.creada from cupones_vistas v where v.codigo = k.codigo and v.idioma = 'es') as vista_creada,
             (select json_object_agg(v.idioma, v.creada) from cupones_vistas v where v.codigo = k.codigo) as vistas,
             exists (select 1 from cupones_logos l where l.codigo = k.codigo) as con_logo
      from cupones k where k.lote is null order by k.creado desc limit 500`;
    const lotes = await sql<{ id: string; nombre: string; creado_por: string; creado: Date; total: string; activos: string; con_mail: string; usados: string; codigo: string }[]>`
      select l.id, l.nombre, l.creado_por, l.creado,
             count(k.*) as total, count(k.*) filter (where k.activo) as activos, count(k.email) as con_mail,
             (select count(distinct (u.cupon, u.usuario_id)) from cupon_usos u join cupones x on x.codigo = u.cupon where x.lote = l.id and u.estado = 'usado') as usados,
             min(k.codigo) as codigo
      from cupon_lotes l join cupones k on k.lote = l.id
      group by l.id order by l.creado desc limit 200`;
    // Las condiciones de cada lote, de uno de sus cupones (son iguales en todos).
    const loteTerms = lotes.length === 0 ? [] : await sql<Coupon[]>`select * from cupones where codigo in ${sql(lotes.map((l) => l.codigo))}`;
    const uses = await sql<{ cupon: string; producto: string | null; usados: string; reservados: string; resignado: string }[]>`
      select cupon, producto,
             count(*) filter (where estado = 'usado') as usados,
             count(*) filter (where estado = 'reservado' and creado > now() - make_interval(days => ${RESERVE_DAYS})) as reservados,
             coalesce(sum(resignado) filter (where estado = 'usado'), 0) as resignado
      from cupon_usos group by cupon, producto`;
    // Un cupón combinado tiene dos usos por persona: los usos se cuentan por persona.
    const people = await sql<{ cupon: string; usados: string; reservados: string }[]>`
      select cupon,
             count(distinct usuario_id) filter (where estado = 'usado') as usados,
             count(distinct usuario_id) filter (where estado = 'reservado' and creado > now() - make_interval(days => ${RESERVE_DAYS})
               and not exists (select 1 from cupon_usos o where o.cupon = u.cupon and o.usuario_id = u.usuario_id and o.estado = 'usado')) as reservados
      from cupon_usos u group by cupon`;
    const personas = new Map(people.map((p) => [p.cupon, { usados: Number(p.usados), reservados: Number(p.reservados) }]));
    return c.json({
      ocasiones: COUPON_OCCASIONS,
      productos: COUPON_PRODUCTS,
      cupones: rows.map((r) => {
        const mine = uses.filter((u) => u.cupon === r.codigo);
        return {
          ...couponView(r),
          corto: r.corto,
          conVista: r.con_vista,
          vistaCreada: r.vista_creada?.toISOString() ?? null,
          // Cuándo se subió la imagen de cada idioma (las que hay).
          vistas: Object.fromEntries(Object.entries(r.vistas ?? {}).map(([l, d]) => [l, new Date(d).toISOString()])),
          conLogo: r.con_logo,
          socio: r.socio,
          socioLink: r.socio_link,
          desde: r.desde.toISOString(),
          hasta: r.hasta?.toISOString() ?? null,
          maxUsos: r.max_usos,
          activo: r.activo,
          nota: r.nota,
          origen: r.origen,
          creadoPor: r.creado_por,
          creado: r.creado.toISOString(),
          email: r.email === null ? null : open(r.email),
          usados: personas.get(r.codigo)?.usados ?? 0,
          reservados: personas.get(r.codigo)?.reservados ?? 0,
          satsResignados: mine.reduce((a, u) => a + BigInt(u.resignado), 0n).toString(),
          porProducto: Object.fromEntries(mine.filter((u) => u.producto !== null && Number(u.usados) > 0).map((u) => [u.producto, Number(u.usados)])),
        };
      }),
      lotes: lotes.map((l) => {
        const k = loteTerms.find((x) => x.codigo === l.codigo);
        return {
          id: l.id,
          nombre: l.nombre,
          creadoPor: l.creado_por,
          creado: l.creado.toISOString(),
          total: Number(l.total),
          activos: Number(l.activos),
          conMail: Number(l.con_mail),
          usados: Number(l.usados),
          ...(k === undefined ? { descuento: null, productos: [], da: null } : couponView(k)),
          desde: k?.desde.toISOString() ?? null,
          hasta: k?.hasta?.toISOString() ?? null,
          nota: k?.nota ?? '',
        };
      }),
    });
  });

  /** Las condiciones de un cupón (o de todos los de un lote), validadas. */
  const termsOf = (b: Record<string, unknown>) => {
    const descuento = b.descuento === null || b.descuento === undefined ? null : b.descuento;
    if (descuento !== null && (typeof descuento !== 'number' || !Number.isInteger(descuento) || descuento < 1 || descuento > 100)) throw new ApiError(400, 'pedido_invalido');
    const productos = Array.isArray(b.productos) ? b.productos : [];
    if (!productos.every((p) => (COUPON_PRODUCTS as readonly unknown[]).includes(p))) throw new ApiError(400, 'pedido_invalido');
    const da = b.da === null || b.da === undefined ? null : (b.da as Record<string, unknown>);
    const credits = da === null ? { regalos: null, listas: null, ocasiones: [] } : creditsOf(da);
    if (descuento === null && credits.regalos === null && credits.listas === null) throw new ApiError(400, 'pedido_invalido');
    const date = (v: unknown): Date | null => {
      if (v === null || v === undefined || v === '') return null;
      const d = typeof v === 'string' ? new Date(v) : null;
      if (d === null || Number.isNaN(d.getTime())) throw new ApiError(400, 'pedido_invalido');
      return d;
    };
    const desde = date(b.desde) ?? new Date();
    const hasta = date(b.hasta);
    if (hasta !== null && hasta <= desde) throw new ApiError(400, 'pedido_invalido');
    return {
      descuento: descuento as number | null,
      productos: productos as string[],
      daRegalos: credits.regalos,
      daListas: credits.listas,
      ocasiones: credits.ocasiones,
      desde,
      hasta,
      nota: typeof b.nota === 'string' ? b.nota.trim().slice(0, 300) : '',
    };
  };
  type Terms = ReturnType<typeof termsOf>;
  const insertCoupon = (tx: Tx, code: string, t: Terms, maxUsos: number, email: string | null, lote: string | null, by: string) => tx`
    insert into cupones (codigo, descuento, productos, da_regalos, da_listas, ocasiones, desde, hasta, max_usos, nota, creado_por, email, email_huella, lote)
    values (${code}, ${t.descuento}, ${t.productos}, ${t.daRegalos}, ${t.daListas}, ${t.ocasiones}, ${t.desde}, ${t.hasta}, ${maxUsos}, ${t.nota}, ${by}, ${email === null ? null : seal(email)}, ${email === null ? null : mailHash(email)}, ${lote})
    on conflict (codigo) do nothing returning codigo`;

  /** Un cupón. Con `email`, solo lo usa esa cuenta (y una vez). */
  app.post('/api/admin/cupones', async (c) => {
    const account = await admin(c, true);
    const b = await body(c);
    const code = normalizeCode(b.codigo);
    if (code === null || code.length > 20) throw new ApiError(400, 'pedido_invalido');
    const terms = termsOf(b);
    const email = b.email === null || b.email === undefined || b.email === '' ? null : normalizeEmail(b.email);
    if (email === null && b.email !== null && b.email !== undefined && b.email !== '') throw new ApiError(400, 'pedido_invalido');
    const maxUsos = email !== null ? 1 : b.maxUsos;
    if (typeof maxUsos !== 'number' || !Number.isInteger(maxUsos) || maxUsos < 1 || maxUsos > 1_000_000) throw new ApiError(400, 'pedido_invalido');
    const inserted = await insertCoupon(sql, code, terms, maxUsos, email, null, account.email);
    if (inserted.length === 0) throw new ApiError(409, 'cupon_existente');
    await sql`insert into registro_admin (email, accion, detalle) values (${account.email}, 'cupon_creado', ${email === null ? code : `${code} para un mail`})`;
    return c.json({ codigo: code }, 201);
  });

  /** Validar un tope de usos de un cupón abierto. */
  const usesOf1 = (v: unknown, max = 1_000_000): number => {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > max) throw new ApiError(400, 'pedido_invalido');
    return v;
  };

  /**
   * El cupón de un medio, de una sola vez (handoff 14/12/2026): crea el cupón abierto, le pone el
   * nombre y el link de quien lo promueve y su logo, todo en una transacción y con una sola
   * passkey (no puede quedar un cupón sin su nombre). Con `conductor`, también el del influencer o
   * conductor (podcasts y canales): mismo medio y misma vigencia, con su propio código y pocos usos,
   * y siempre un pack Node (10 regalos y 1 lista) sin costo (Rodolfo, 14/12/2026), el que promete
   * la propuesta («Exclusivo para vos»).
   * No pasa por los topes del conector: es del admin.
   */
  app.post('/api/admin/cupones/medio', async (c) => {
    const account = await admin(c, true);
    const b = await body(c);
    const code = normalizeCode(b.codigo);
    // El mismo formato que /medios/CODIGO: 4 a 20 letras y números.
    if (code === null || code.length > 20) throw new ApiError(400, 'pedido_invalido');
    const socio = typeof b.socio === 'string' && b.socio.trim().length >= 1 && b.socio.trim().length <= 60 ? b.socio.trim() : null;
    if (socio === null) throw new ApiError(400, 'pedido_invalido');
    const link = partnerLinkOf(b.link);
    const logo = b.logo === undefined || b.logo === null ? null : parseLogo(b.logo);
    const terms = { ...termsOf(b), nota: `Medio: ${socio}${typeof b.nota === 'string' && b.nota.trim() !== '' ? ` · ${b.nota.trim()}` : ''}`.slice(0, 300) };
    const maxUsos = usesOf1(b.maxUsos);
    let conductor: { codigo: string; maxUsos: number } | null = null;
    if (b.conductor !== undefined && b.conductor !== null) {
      const k = b.conductor as Record<string, unknown>;
      const cc = normalizeCode(k.codigo);
      if (cc === null || cc.length > 20 || cc === code) throw new ApiError(400, 'pedido_invalido');
      conductor = { codigo: cc, maxUsos: usesOf1(k.maxUsos, 1000) };
    }
    const creados = await sql.begin(async (tx) => {
      const packNode = { ...terms, descuento: 100, productos: [MEDIA_INFLUENCER_PRODUCT], daRegalos: null, daListas: null, ocasiones: [] };
      const todos = [
        { codigo: code, maxUsos, terms },
        ...(conductor === null ? [] : [{ ...conductor, terms: { ...packNode, nota: `${terms.nota} (influencer: pack Node sin costo)`.slice(0, 300) } }]),
      ];
      for (const k of todos) {
        if ((await insertCoupon(tx, k.codigo, k.terms, k.maxUsos, null, null, account.email)).length === 0) throw new ApiError(409, 'cupon_existente');
        await tx`update cupones set socio = ${socio}, socio_link = ${link} where codigo = ${k.codigo}`;
        if (logo !== null) await tx`insert into cupones_logos (codigo, datos) values (${k.codigo}, ${Buffer.from(logo)})`;
      }
      const detalle = `${code}: ${socio}${link === null ? '' : ` (${link})`}${logo === null ? '' : ', con logo'}${conductor === null ? '' : `; conductor ${conductor.codigo}`}`;
      await tx`insert into registro_admin (email, accion, detalle) values (${account.email}, 'cupon_medio', ${detalle})`;
      return tx<{ codigo: string; corto: string }[]>`select codigo, corto from cupones where codigo in ${tx(todos.map((k) => k.codigo))}`;
    });
    const corto = (k: string) => creados.find((r) => r.codigo === k)?.corto ?? '';
    return c.json({ codigo: code, corto: corto(code), conductor: conductor === null ? null : { codigo: conductor.codigo, corto: corto(conductor.codigo) } }, 201);
  });

  /**
   * Editar un cupón y sus datos (Rodolfo, 14/12/2026): qué da, vigencia, usos, nota, y nombre, link
   * y logo de quien lo promueve, con una sola passkey y en una transacción. El código y el link
   * corto no cambian. `logo`: sin el campo no cambia, null lo saca, un PNG lo reemplaza. Los usos
   * no bajan de los ya usados; uno para un mail sigue siendo de un uso. Las imágenes del link se
   * borran para volver a armarlas con los datos nuevos. Queda en registro_admin.
   */
  app.post('/api/admin/cupones/:codigo/editar', async (c) => {
    const account = await admin(c, true);
    const code = codeOf(c.req.param('codigo'));
    const b = await body(c);
    const terms = termsOf(b);
    const maxUsos = usesOf1(b.maxUsos);
    const socio = b.socio === null || b.socio === undefined || (typeof b.socio === 'string' && b.socio.trim() === '') ? null : typeof b.socio === 'string' && b.socio.trim().length <= 60 ? b.socio.trim() : undefined;
    if (socio === undefined) throw new ApiError(400, 'pedido_invalido');
    const link = socio === null ? null : partnerLinkOf(b.link);
    const logo = b.logo === undefined ? undefined : b.logo === null ? null : parseLogo(b.logo);
    await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext(${`cupon:${code}`}))`;
      const [k] = await tx<Coupon[]>`select * from cupones where codigo = ${code}`;
      if (k === undefined) throw new ApiError(404, 'no_encontrado');
      if (k.email !== null && maxUsos !== 1) throw new ApiError(409, 'cupon_de_un_uso');
      if (maxUsos < (await usesTaken(tx, code))) throw new ApiError(409, 'usos_menos_que_usados');
      await tx`
        update cupones set descuento = ${terms.descuento}, productos = ${terms.productos}, da_regalos = ${terms.daRegalos}, da_listas = ${terms.daListas},
          ocasiones = ${terms.ocasiones}, desde = ${terms.desde}, hasta = ${terms.hasta}, max_usos = ${maxUsos}, nota = ${terms.nota},
          socio = ${socio}, socio_link = ${link}
        where codigo = ${code}`;
      if (logo === null) await tx`delete from cupones_logos where codigo = ${code}`;
      else if (logo !== undefined) await tx`insert into cupones_logos (codigo, datos) values (${code}, ${Buffer.from(logo)}) on conflict (codigo) do update set datos = excluded.datos, creado = now()`;
      await tx`delete from cupones_vistas where codigo = ${code}`;
      const cambios = [
        `usos ${k.max_usos} → ${maxUsos}`,
        `socio ${k.socio ?? '—'} → ${socio ?? '—'}`,
        ...(logo === undefined ? [] : [logo === null ? 'logo quitado' : 'logo nuevo']),
      ];
      await tx`insert into registro_admin (email, accion, detalle) values (${account.email}, 'cupon_editado', ${`${code}: ${cambios.join(', ')}`})`;
    });
    return c.json({ codigo: code });
  });

  /** Cambiar la oferta estándar para medios. Pide passkey y queda en registro_admin. */
  app.post('/api/admin/medios/oferta', async (c) => {
    const account = await admin(c, true);
    const b = await body(c);
    const t = termsOf({ descuento: b.descuento, productos: b.productos, da: b.da });
    const dias = usesOf1(b.dias, 366);
    const offer: MediaOffer = {
      descuento: t.descuento,
      productos: t.productos,
      da: t.daRegalos === null && t.daListas === null ? null : { regalos: t.daRegalos, listas: t.daListas, ocasiones: t.ocasiones },
      maxUsos: usesOf1(b.maxUsos),
      dias,
    };
    await sql`
      insert into ajustes (clave, valor) values ('oferta_medios', ${JSON.stringify(offer)})
      on conflict (clave) do update set valor = excluded.valor, actualizado = now()`;
    await sql`insert into registro_admin (email, accion, detalle) values (${account.email}, 'oferta_medios', ${JSON.stringify(offer)})`;
    return c.json(offer);
  });

  /**
   * Un lote: `cantidad` códigos sueltos o uno por cada mail de `emails` (por ejemplo, de un CSV;
   * pueden ser de personas que todavía no tienen cuenta). Todos de un solo uso, con prefijo y 8
   * caracteres al azar. Devuelve los códigos para armar el CSV con los links de invitación.
   */
  app.post('/api/admin/cupones/lotes', async (c) => {
    const account = await admin(c, true);
    const b = await body(c);
    const nombre = typeof b.nombre === 'string' ? b.nombre.trim().slice(0, 80) : '';
    if (nombre === '') throw new ApiError(400, 'lote_invalido');
    const prefijo = b.prefijo === undefined || b.prefijo === null || b.prefijo === '' ? '' : typeof b.prefijo === 'string' ? b.prefijo.trim().toUpperCase() : null;
    if (prefijo === null || !/^[A-Z0-9]{0,12}$/.test(prefijo)) throw new ApiError(400, 'lote_invalido');
    const terms = termsOf(b);
    let emails: (string | null)[];
    if (Array.isArray(b.emails)) {
      const ok = b.emails.map(normalizeEmail);
      if (ok.some((e) => e === null)) throw new ApiError(400, 'lote_invalido');
      emails = [...new Set(ok as string[])];
    } else {
      const n = b.cantidad;
      if (typeof n !== 'number' || !Number.isInteger(n)) throw new ApiError(400, 'lote_invalido');
      emails = Array.from({ length: n }, () => null);
    }
    if (emails.length < 1 || emails.length > 2000) throw new ApiError(400, 'lote_invalido');
    const result = await sql.begin(async (tx) => {
      const [lote] = await tx<{ id: string }[]>`insert into cupon_lotes (nombre, creado_por) values (${nombre}, ${account.email}) returning id`;
      const codes: { codigo: string; email: string | null }[] = [];
      for (const email of emails) {
        // 40 bits al azar: un choque es rarísimo, pero si pasa se sortea otro.
        for (;;) {
          const code = prefijo + randomCodePart();
          if ((await insertCoupon(tx, code, terms, 1, email, lote!.id, account.email)).length > 0) {
            codes.push({ codigo: code, email });
            break;
          }
        }
      }
      await tx`insert into registro_admin (email, accion, detalle) values (${account.email}, 'lote_creado', ${`${nombre}: ${codes.length} cupones`})`;
      return { id: lote!.id, codes };
    });
    return c.json({ lote: result.id, cupones: result.codes }, 201);
  });

  /** Los cupones de un lote, con mail y si ya se usaron (para bajar el CSV). */
  app.get('/api/admin/cupones/lotes/:id', async (c) => {
    await admin(c, false);
    const id = c.req.param('id');
    if (!/^[0-9]{1,18}$/.test(id)) throw new ApiError(404, 'no_encontrado');
    const [lote] = await sql<{ nombre: string }[]>`select nombre from cupon_lotes where id = ${id}`;
    if (lote === undefined) throw new ApiError(404, 'no_encontrado');
    const rows = await sql<{ codigo: string; email: string | null; usado: boolean }[]>`
      select k.codigo, k.email, exists (select 1 from cupon_usos u where u.cupon = k.codigo and u.estado = 'usado') as usado
      from cupones k where k.lote = ${id} order by k.codigo`;
    // El mail está sellado: se abre acá y se ordena en memoria (con mail primero).
    const cupones = rows
      .map((r) => ({ ...r, email: r.email === null ? null : open(r.email) }))
      .sort((a, b) => (a.email === null ? 1 : 0) - (b.email === null ? 1 : 0) || (a.email ?? '').localeCompare(b.email ?? '') || a.codigo.localeCompare(b.codigo));
    return c.json({ nombre: lote.nombre, cupones });
  });

  /** Pausar o reactivar todos los cupones de un lote. */
  app.post('/api/admin/cupones/lotes/:id/activo', async (c) => {
    const account = await admin(c, true);
    const id = c.req.param('id');
    if (!/^[0-9]{1,18}$/.test(id)) throw new ApiError(404, 'no_encontrado');
    const { activo } = await body(c);
    if (typeof activo !== 'boolean') throw new ApiError(400, 'pedido_invalido');
    const rows = await sql`update cupones set activo = ${activo} where lote = ${id} returning codigo`;
    if (rows.length === 0) throw new ApiError(404, 'no_encontrado');
    await sql`insert into registro_admin (email, accion, detalle) values (${account.email}, ${activo ? 'lote_reactivado' : 'lote_pausado'}, ${id})`;
    return c.json({ lote: id, activo });
  });

  /** Pausar o reactivar (lo que da un cupón usado no se edita: se pausa y se crea otro). */
  /**
   * La imagen del cupón para la vista previa de su link corto. La arma el navegador del admin al
   * copiar o compartir el cupón; no exige passkey (no cambia qué da el cupón).
   */
  app.post('/api/admin/cupones/:codigo/vista', async (c) => {
    await admin(c, false);
    const code = codeOf(c.req.param('codigo'));
    const b = await body(c);
    const data = parsePreview(b.imagen);
    if (b.idioma !== undefined && !(COUPON_LANGS as readonly unknown[]).includes(b.idioma)) throw new ApiError(400, 'pedido_invalido');
    const lang = (b.idioma ?? 'es') as CouponLang;
    const rows = await sql`
      insert into cupones_vistas (codigo, idioma, datos) select codigo, ${lang}, ${Buffer.from(data)} from cupones where codigo = ${code}
      on conflict (codigo, idioma) do update set datos = excluded.datos, creada = now()
      returning codigo`;
    if (rows.length === 0) throw new ApiError(404, 'cupon_invalido');
    return c.body(null, 204);
  });

  /**
   * Poner, cambiar o sacar (imagen: null) el logo de quien promueve el cupón. Cambia lo que ve el
   * público: pide passkey y queda en registro_admin. La imagen de la vista previa se borra para que
   * el admin la vuelva a armar con el logo.
   */
  app.post('/api/admin/cupones/:codigo/logo', async (c) => {
    const account = await admin(c, true);
    const code = codeOf(c.req.param('codigo'));
    const b = await body(c);
    const data = b.imagen === null ? null : parseLogo(b.imagen);
    await sql.begin(async (tx) => {
      const [k] = await tx`select 1 from cupones where codigo = ${code}`;
      if (k === undefined) throw new ApiError(404, 'cupon_invalido');
      if (data === null) await tx`delete from cupones_logos where codigo = ${code}`;
      else await tx`insert into cupones_logos (codigo, datos) values (${code}, ${Buffer.from(data)}) on conflict (codigo) do update set datos = excluded.datos, creado = now()`;
      await tx`delete from cupones_vistas where codigo = ${code}`;
      await tx`insert into registro_admin (email, accion, detalle) values (${account.email}, ${data === null ? 'cupon_logo_quitado' : 'cupon_logo'}, ${code})`;
    });
    return c.body(null, 204);
  });

  /**
   * El nombre de quien promueve el cupón (6/12/2026): con el logo, quien entra por su link ve «Te
   * invita {nombre}…». null lo saca. Pide passkey y queda en registro_admin.
   */
  app.post('/api/admin/cupones/:codigo/socio', async (c) => {
    const account = await admin(c, true);
    const code = codeOf(c.req.param('codigo'));
    const b = await body(c);
    const socio = b.socio === null ? null : typeof b.socio === 'string' && b.socio.trim().length >= 1 && b.socio.trim().length <= 60 ? b.socio.trim() : undefined;
    if (socio === undefined) throw new ApiError(400, 'pedido_invalido');
    // El link a su sitio: opcional, solo https y una dirección válida.
    const link = partnerLinkOf(b.link);
    const rows = await sql`update cupones set socio = ${socio}, socio_link = ${socio === null ? null : link} where codigo = ${code} returning codigo`;
    if (rows.length === 0) throw new ApiError(404, 'cupon_invalido');
    await sql`insert into registro_admin (email, accion, detalle) values (${account.email}, 'cupon_socio', ${`${code}: ${socio ?? '—'}${link === null ? '' : ` (${link})`}`})`;
    return c.json({ socio, link: socio === null ? null : link });
  });

  /**
   * Cambiar el tope de usos de un cupón (Claudia, 25/10): para ampliarlo, o bajarlo sin quedar por
   * debajo de los que ya se usaron o están reservados. Pide passkey y queda en registro_admin. Uno
   * para un mail sigue siendo de un uso.
   */
  app.post('/api/admin/cupones/:codigo/usos', async (c) => {
    const account = await admin(c, true);
    const code = codeOf(c.req.param('codigo'));
    const { maxUsos } = await body(c);
    if (typeof maxUsos !== 'number' || !Number.isInteger(maxUsos) || maxUsos < 1 || maxUsos > 1_000_000) throw new ApiError(400, 'pedido_invalido');
    await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext(${`cupon:${code}`}))`;
      const [k] = await tx<Coupon[]>`select * from cupones where codigo = ${code}`;
      if (k === undefined) throw new ApiError(404, 'no_encontrado');
      if (k.email !== null) throw new ApiError(409, 'cupon_de_un_uso');
      if (maxUsos < (await usesTaken(tx, code))) throw new ApiError(409, 'usos_menos_que_usados');
      await tx`update cupones set max_usos = ${maxUsos} where codigo = ${code}`;
      await tx`insert into registro_admin (email, accion, detalle) values (${account.email}, 'cupon_usos', ${`${code}: ${k.max_usos} → ${maxUsos}`})`;
    });
    return c.json({ codigo: code, maxUsos });
  });

  app.post('/api/admin/cupones/:codigo/activo', async (c) => {
    const account = await admin(c, true);
    const code = codeOf(c.req.param('codigo'));
    const { activo } = await body(c);
    if (typeof activo !== 'boolean') throw new ApiError(400, 'pedido_invalido');
    const rows = await sql`update cupones set activo = ${activo} where codigo = ${code} returning codigo`;
    if (rows.length === 0) throw new ApiError(404, 'no_encontrado');
    await sql`insert into registro_admin (email, accion, detalle) values (${account.email}, ${activo ? 'cupon_reactivado' : 'cupon_pausado'}, ${code})`;
    return c.json({ codigo: code, activo });
  });
}
