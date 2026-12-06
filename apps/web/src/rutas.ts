// Las páginas del sitio, para los buscadores (handoff SEO, 2/12/2026). Una sola tabla para el
// título y la descripción de cada página, la URL canónica, el sitemap y el 404: lo que no está
// acá (ni es un link de regalo, lista o cupón) es una página que no existe.

/** Páginas públicas: van al sitemap y se indexan (solo en mainnet). */
export const PUBLIC_PAGES = ['/', '/por-que', '/regalar', '/listas/nueva', '/precios', '/comparativa', '/empresas', '/exchange', '/sin-custodia', '/mediakit', '/privacidad'] as const;
export type PublicPage = (typeof PUBLIC_PAGES)[number];

/** Páginas que existen pero no se indexan: privadas, de una persona o de un paso. */
const PRIVATE_EXACT = ['/aporte', '/admin', '/cupones', '/cupones.html', '/panel', '/abrir', '/arrepentimiento', '/vincular', '/comprar'];
const PRIVATE_PATTERNS = [
  /^\/r\/[A-Za-z0-9_-]{22}(\/que-hago)?$/,
  /^\/l\/[A-Za-z0-9_-]{22}$/,
  /^\/c\/[A-HJKMNP-Za-hjkmnp-z2-9]{5}$/,
  /^\/invitacion\/[A-Za-z0-9]{4,24}$/,
  /^\/de\/[a-z0-9-]{1,32}$/,
  // Propuesta para medios (6/12/2026): para mandar por link, no para buscadores.
  /^\/medios(\/[A-Za-z0-9]{4,20})?$/,
];

const trim = (path: string): string => (path.length > 1 ? path.replace(/\/+$/, '') : path) || '/';

/**
 * Idiomas con dirección propia (bloque 3 del SEO, 2/12/2026): /en/, /pt/ e /it/. El castellano va
 * sin prefijo, una sola dirección con vos (el tú se elige solo en el navegador).
 */
export const PREFIXED_LANGS = ['en', 'pt', 'it'] as const;
export type PrefixedLang = (typeof PREFIXED_LANGS)[number];
export type PageLang = 'es' | PrefixedLang;

/** El idioma de la dirección y lo que queda sin el prefijo. Sin prefijo, null. */
export function splitLang(pathname: string): { readonly lang: PrefixedLang | null; readonly rest: string } {
  const m = /^\/(en|pt|it)(\/.*)?$/.exec(pathname);
  if (m === null) return { lang: null, rest: pathname };
  return { lang: m[1] as PrefixedLang, rest: m[2] === undefined || m[2] === '' ? '/' : m[2] };
}

/** La dirección de una página pública en un idioma. */
export function localizedPath(page: PublicPage, lang: PageLang): string {
  if (lang === 'es') return page;
  return page === '/' ? `/${lang}/` : `/${lang}${page}`;
}

export type PageKind =
  | { readonly kind: 'publica'; readonly page: PublicPage; readonly lang: PageLang }
  | { readonly kind: 'privada' }
  | { readonly kind: 'no_existe' };

export function pageKind(pathname: string): PageKind {
  const { lang, rest } = splitLang(pathname);
  const p = trim(rest);
  const pub = PUBLIC_PAGES.find((x) => x === p);
  if (pub !== undefined) return { kind: 'publica', page: pub, lang: lang ?? 'es' };
  // Con prefijo de idioma solo existen las páginas públicas.
  if (lang === null && (PRIVATE_EXACT.includes(p) || PRIVATE_PATTERNS.some((r) => r.test(p)))) return { kind: 'privada' };
  return { kind: 'no_existe' };
}

/**
 * Un link interno a una página pública, en el idioma de la visita (los componentes escriben las
 * direcciones en castellano). Lo demás queda igual.
 */
export function localizeHref(href: string, lang: PageLang): string {
  if (lang === 'es' || !href.startsWith('/') || href.startsWith('//')) return href;
  const m = /^([^?#]*)(.*)$/.exec(href);
  const path = m?.[1] ?? href;
  const tail = m?.[2] ?? '';
  if (splitLang(path).lang !== null) return href;
  const page = PUBLIC_PAGES.find((x) => x === trim(path));
  return page === undefined ? href : `${localizedPath(page, lang)}${tail}`;
}

/** La clave de i18n del título y la descripción de cada página pública. */
export const SEO_KEY: Readonly<Record<PublicPage, string>> = {
  '/': 'home',
  '/por-que': 'porque',
  '/regalar': 'regalar',
  '/listas/nueva': 'lista',
  '/precios': 'precios',
  '/comparativa': 'comparativa',
  '/empresas': 'empresas',
  '/exchange': 'exchange',
  '/sin-custodia': 'sinCustodia',
  '/mediakit': 'mediakit',
  '/privacidad': 'privacidad',
};

export const SITE = 'https://regalalebitcoin.com';
