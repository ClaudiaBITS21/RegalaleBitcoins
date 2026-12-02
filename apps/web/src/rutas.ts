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
];

const trim = (path: string): string => (path.length > 1 ? path.replace(/\/+$/, '') : path) || '/';

export type PageKind = { readonly kind: 'publica'; readonly page: PublicPage } | { readonly kind: 'privada' } | { readonly kind: 'no_existe' };

export function pageKind(pathname: string): PageKind {
  const p = trim(pathname);
  const pub = PUBLIC_PAGES.find((x) => x === p);
  if (pub !== undefined) return { kind: 'publica', page: pub };
  if (PRIVATE_EXACT.includes(p) || PRIVATE_PATTERNS.some((r) => r.test(p))) return { kind: 'privada' };
  return { kind: 'no_existe' };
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
