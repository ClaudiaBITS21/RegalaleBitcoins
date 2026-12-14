import { isLang, type Lang } from '@regalale/core';
import type { Hono, MiddlewareHandler } from 'hono';
import type { Sql } from './db.ts';
import { ApiError } from './errors.ts';
import { type Coupon, type CouponLang, couponLang, findCouponPreview, normalizeShortCode, shownCoupon } from './coupons.ts';
import { findGift } from './gifts.ts';
import { MARCAS } from './marca.ts';
import { securityHeaders } from './security.ts';

// Vista previa del link de un regalo (Rodolfo, 21/10): WhatsApp y las redes leen la página del
// link desde su servidor, sin el # (la clave del regalo nunca les llega). Para /r/<id> se sirve
// la misma web, pero con la imagen de la tarjeta de ese regalo y «Un regalo para <nombre>».

export const PREVIEW_MAX_BYTES = 400_000;
const GIFT_ID = /^[A-Za-z0-9_-]{22}$/;

/** La imagen para compartir: solo JPEG, entre 1 KB y 400 KB. */
export function parsePreview(value: unknown): Uint8Array {
  if (typeof value !== 'string' || value.length > Math.ceil(PREVIEW_MAX_BYTES / 3) * 4 + 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    throw new ApiError(400, 'pedido_invalido');
  }
  const data = new Uint8Array(Buffer.from(value, 'base64'));
  if (data.length < 1000 || data.length > PREVIEW_MAX_BYTES || data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) throw new ApiError(400, 'pedido_invalido');
  return data;
}

async function findPreview(sql: Sql, id: string): Promise<Uint8Array | null> {
  if (!GIFT_ID.test(id)) return null;
  const [r] = await sql<{ datos: Buffer }[]>`select datos from vistas where regalo_id = ${id}`;
  return r === undefined ? null : new Uint8Array(r.datos);
}

/** Cuándo se subió la imagen (null si no hay): va en su URL, así una imagen rehecha no sale de un caché. */
async function previewVersion(sql: Sql, id: string): Promise<number | null> {
  if (!GIFT_ID.test(id)) return null;
  const [r] = await sql<{ creada: Date }[]>`select creada from vistas where regalo_id = ${id}`;
  return r === undefined ? null : Math.floor(r.creada.getTime() / 1000);
}

// El título es la frase de Claudia (04/11/2026), sin el nombre de quien recibe y sin copete
// (08/11/2026): la vista previa no dice para quién es. «te» vale igual con vos y con tú.
const TITLE: Readonly<Record<Lang, string>> = {
  es: 'Alguien que te quiere, te lo demostró regalándote Bitcoin.',
  pt: 'Alguém que gosta de você demonstrou isso te dando Bitcoin de presente.',
  en: 'Someone who loves you showed it by giving you Bitcoin.',
  it: 'Qualcuno che ti vuole bene te l’ha dimostrato regalandoti Bitcoin.',
};

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** Cambia el contenido de una etiqueta <meta> (por property o name) en el HTML de la web. */
function setMeta(html: string, key: string, value: string): string {
  const re = new RegExp(`(<meta\\s+(?:property|name)="${key.replace(/[.:]/g, '\\$&')}"\\s+content=")[^"]*(")`);
  return re.test(html) ? html.replace(re, `$1${esc(value)}$2`) : html.replace('</head>', `<meta property="${key}" content="${esc(value)}" />\n</head>`);
}

/** Saca una etiqueta <meta> (por property o name) del HTML de la web. */
function dropMeta(html: string, key: string): string {
  return html.replace(new RegExp(`\\s*<meta\\s+(?:property|name)="${key.replace(/[.:]/g, '\\$&')}"\\s+content="[^"]*"\\s*/?>`), '');
}

/** Título, imagen y link de la vista previa. Sin `description`, la vista previa va sin copete. */
export function withGiftMeta(html: string, m: { title: string; description: string | null; image: string; url: string; alt: string; site?: string }): string {
  let out = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(m.title)}</title>`);
  // El nombre del sitio, el de la marca del idioma del link (marca.ts).
  if (m.site !== undefined) {
    out = setMeta(out, 'og:site_name', m.site);
    for (const k of ['application-name', 'apple-mobile-web-app-title']) {
      out = out.replace(new RegExp(`(<meta\\s+name="${k}"\\s+content=")[^"]*(")`), `$1${esc(m.site)}$2`);
    }
  }
  for (const [k, v] of [
    ['og:title', m.title],
    ['og:description', m.description],
    ['og:image', m.image],
    ['og:image:alt', m.alt],
    ['og:url', m.url],
    ['twitter:title', m.title],
    ['twitter:description', m.description],
    ['twitter:image', m.image],
  ] as const) {
    out = v === null ? dropMeta(out, k) : setMeta(out, k, v);
  }
  return m.description === null ? dropMeta(out, 'description') : out;
}

export function registerShareRoutes(app: Hono, deps: { sql: Sql; publicUrl: string; indexHtml: () => Promise<string> }): void {
  const { sql, publicUrl, indexHtml } = deps;

  app.get('/api/gifts/:id/vista.jpg', async (c) => {
    const data = await findPreview(sql, c.req.param('id'));
    if (data === null) return c.redirect(`${publicUrl}/og.jpg`, 302);
    return c.body(data as Uint8Array<ArrayBuffer>, 200, {
      'content-type': 'image/jpeg',
      'cache-control': 'public, max-age=31536000, immutable',
      'content-security-policy': "default-src 'none'; sandbox",
      'content-disposition': 'inline',
    });
  });

  app.use('/r/*', securityHeaders());
  // Un link de regalo o de cupón es de una persona: los buscadores no lo indexan (SEO, 2/12/2026).
  const noIndex: MiddlewareHandler = async (c, next) => {
    await next();
    c.header('x-robots-tag', 'noindex');
  };
  app.use('/r/*', noIndex);
  app.use('/c/*', noIndex);
  app.get('/r/:id', async (c) => {
    let html: string;
    try {
      html = await indexHtml();
    } catch (e) {
      console.error(`Vista previa: sin la web (${(e as Error).message})`);
      throw new ApiError(502, 'cadena_no_disponible', 'Sin la web para la vista previa.');
    }
    const id = c.req.param('id');
    const gift = GIFT_ID.test(id) ? await findGift(sql, id).catch(() => null) : null;
    c.header('cache-control', 'no-cache');
    if (gift === null) return c.html(html);
    const lang: Lang = isLang(gift.lang) ? gift.lang : 'es';
    const title = TITLE[lang];
    const version = await previewVersion(sql, id);
    return c.html(
      withGiftMeta(html, {
        title,
        description: null,
        image: version !== null ? `${publicUrl}/api/gifts/${id}/vista.jpg?v=${version}` : `${publicUrl}/og${MARCAS[lang].sufijo}.jpg`,
        url: `${publicUrl}/r/${id}`,
        alt: title,
        site: MARCAS[lang].nombre,
      }),
    );
  });

  // «¿Qué hago con mis bitcoin?» del regalo (handoff 2026-11-30): la web de siempre, sin vista previa propia.
  app.get('/r/:id/que-hago', async (c) => {
    let html: string;
    try {
      html = await indexHtml();
    } catch (e) {
      console.error(`Sin la web: ${(e as Error).message}`);
      throw new ApiError(502, 'cadena_no_disponible', 'Sin la web.');
    }
    c.header('cache-control', 'no-cache');
    return c.html(html);
  });

  // El link corto de un cupón (/c/K7M2P): la web, con la imagen del cupón y lo que da.
  app.use('/c/*', securityHeaders());
  app.get('/c/:corto', async (c) => {
    let html: string;
    try {
      html = await indexHtml();
    } catch (e) {
      console.error(`Vista previa: sin la web (${(e as Error).message})`);
      throw new ApiError(502, 'cadena_no_disponible', 'Sin la web para la vista previa.');
    }
    const corto = normalizeShortCode(c.req.param('corto'));
    const k = corto === null ? null : await shownCoupon(sql, { corto }).catch(() => null);
    c.header('cache-control', 'no-cache');
    if (k === null) return c.html(html);
    // En el idioma en que lo compartió el admin (?l=en, Claudia 04/11/2026); si no, castellano.
    const pedido = c.req.query('l');
    const lang = couponLang(pedido);
    const title = COUPON_TITLE[lang];
    const preview = await findCouponPreview(sql, k.codigo, lang);
    const q = lang === 'es' ? '' : `l=${lang}&`;
    return c.html(
      withGiftMeta(html, {
        title,
        description: couponPreviewText(k, lang),
        image: preview !== null ? `${publicUrl}/api/c/${k.corto}/vista.jpg?${q}v=${preview.version}` : `${publicUrl}/og${MARCAS[lang].sufijo}.jpg`,
        url: `${publicUrl}/c/${k.corto}${pedido !== undefined && /^(es|es-tu|en|pt|it)$/.test(pedido) ? `?l=${pedido}` : ''}`,
        alt: title,
        site: MARCAS[lang].nombre,
      }),
    );
  });
}

const COUPON_TITLE: Readonly<Record<CouponLang, string>> = {
  es: 'Un cupón para Regalale Bitcoin',
  en: 'A coupon for Gift’em Bitcoin',
  pt: 'Um cupom para o Gift em Bitcoin',
  it: 'Un coupon per Regalale Bitcoin',
};

const COUPON_WORDS: Readonly<Record<CouponLang, { off: (n: number) => string; gifts: (n: number) => string; lists: (n: number) => string; and: string; none: string; tail: string }>> = {
  es: { off: (n) => `${n} % de descuento en los packs`, gifts: (n) => (n === 1 ? '1 regalo gratis' : `${n} regalos gratis`), lists: (n) => (n === 1 ? '1 lista gratis' : `${n} listas gratis`), and: ' y ', none: 'Un cupón', tail: 'para regalar bitcoin en regalalebitcoin.com.' },
  en: { off: (n) => `${n}% off plans`, gifts: (n) => (n === 1 ? '1 free gift' : `${n} free gifts`), lists: (n) => (n === 1 ? '1 free list' : `${n} free lists`), and: ' and ', none: 'A coupon', tail: 'to give bitcoin at giftembitcoin.com.' },
  pt: { off: (n) => `${n}% de desconto nos planos`, gifts: (n) => (n === 1 ? '1 presente grátis' : `${n} presentes grátis`), lists: (n) => (n === 1 ? '1 lista grátis' : `${n} listas grátis`), and: ' e ', none: 'Um cupom', tail: 'para presentear bitcoin em giftembitcoin.com.' },
  it: { off: (n) => `${n}% di sconto sui piani`, gifts: (n) => (n === 1 ? '1 regalo gratis' : `${n} regali gratis`), lists: (n) => (n === 1 ? '1 lista gratis' : `${n} liste gratis`), and: ' e ', none: 'Un coupon', tail: 'per regalare bitcoin su regalalebitcoin.com.' },
};

/** Qué da un cupón, en una línea para la vista previa (sin vos ni tú). */
export function couponPreviewText(k: Coupon, lang: CouponLang = 'es'): string {
  const w = COUPON_WORDS[lang];
  const parts: string[] = [];
  if (k.descuento !== null) parts.push(w.off(k.descuento));
  if (k.da_regalos !== null) parts.push(w.gifts(k.da_regalos));
  if (k.da_listas !== null) parts.push(w.lists(k.da_listas));
  // Con tres partes: coma entre las primeras y la conjunción antes de la última.
  const joined = parts.length <= 2 ? parts.join(w.and) : `${parts.slice(0, -1).join(', ')}${w.and}${parts[parts.length - 1]}`;
  const what = parts.length === 0 ? w.none : joined.replace(/^./, (x) => x.toUpperCase());
  return `${what} ${w.tail}`;
}

/**
 * La web vacía (app.html, desde el prerender del 2/12/2026; antes, index.html, que ahora es la home
 * ya dibujada): del disco (WEB_DIST) o de Firebase Hosting, guardada un minuto. Si app.html todavía
 * no existe (la API se publica antes que la web), index.html.
 */
export function indexHtmlLoader(opts: { webDist: string | null; publicUrl: string; fetchImpl?: typeof fetch }): () => Promise<string> {
  let cached: { html: string; at: number } | null = null;
  return async () => {
    if (cached !== null && Date.now() - cached.at < 60_000) return cached.html;
    let html: string;
    if (opts.webDist !== null) {
      const { readFile } = await import('node:fs/promises');
      html = await readFile(`${opts.webDist}/app.html`, 'utf8').catch(() => readFile(`${opts.webDist}/index.html`, 'utf8'));
    } else {
      const get = (file: string) => (opts.fetchImpl ?? fetch)(`${opts.publicUrl}/${file}`, { signal: AbortSignal.timeout(5000) });
      let res = await get('app.html');
      if (res.status === 404) res = await get('index.html');
      if (!res.ok) throw new Error(`la web respondió ${res.status}`);
      html = await res.text();
    }
    cached = { html, at: Date.now() };
    return html;
  };
}
