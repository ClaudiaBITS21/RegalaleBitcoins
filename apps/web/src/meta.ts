import type { Key } from './i18n/index.ts';
import { pageKind, SEO_KEY, SITE } from './rutas.ts';

// Título, descripción, URL canónica e indexación de cada página (handoff SEO, 2/12/2026). En la
// red de prueba no se indexa nada; en mainnet, solo las páginas públicas.

const BRAND = 'Regalale Bitcoin';

function setMeta(attr: 'name' | 'property', key: string, content: string | null): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (content === null) {
    el?.remove();
    return;
  }
  if (el === null) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonical(href: string | null): void {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (href === null) {
    el?.remove();
    return;
  }
  if (el === null) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

/** Lo que va en el <head> para esta dirección (también lo usa el prerender). */
export function headFor(pathname: string, t: (k: Key) => string, mainnet: boolean): { title: string; description: string | null; canonical: string | null; robots: string | null } {
  const kind = pageKind(pathname);
  if (kind.kind === 'no_existe') return { title: `${t('noEncontrada.titulo')} · ${BRAND}`, description: null, canonical: null, robots: 'noindex' };
  if (kind.kind === 'privada') return { title: BRAND, description: null, canonical: null, robots: 'noindex' };
  const k = SEO_KEY[kind.page];
  const name = t(`seo.${k}.titulo` as Key);
  return {
    title: kind.page === '/' ? `${BRAND}: ${name}` : `${name} · ${BRAND}`,
    description: t(`seo.${k}.desc` as Key),
    canonical: mainnet ? `${SITE}${kind.page === '/' ? '/' : kind.page}` : null,
    robots: mainnet ? null : 'noindex',
  };
}

export function applyHead(pathname: string, t: (k: Key) => string, mainnet: boolean): void {
  const h = headFor(pathname, t, mainnet);
  document.title = h.title;
  if (h.description !== null) setMeta('name', 'description', h.description);
  setMeta('name', 'robots', h.robots);
  setCanonical(h.canonical);
}
