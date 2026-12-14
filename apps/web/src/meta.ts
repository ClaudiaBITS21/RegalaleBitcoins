import type { Key } from './i18n/index.ts';
import { localizedPath, pageKind, PREFIXED_LANGS, SEO_KEY, SITE } from './rutas.ts';

// Título, descripción, URL canónica e indexación de cada página (handoff SEO, 2/12/2026). En la
// red de prueba no se indexa nada; en mainnet, solo las páginas públicas.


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

export interface Head {
  readonly title: string;
  readonly description: string | null;
  readonly canonical: string | null;
  readonly robots: string | null;
  /** Las versiones en cada idioma (hreflang), con x-default en castellano. */
  readonly alternates: ReadonlyArray<{ readonly hreflang: string; readonly href: string }>;
}

/** Lo que va en el <head> para esta dirección (también lo usa el prerender). */
export function headFor(pathname: string, t: (k: Key) => string, mainnet: boolean): Head {
  // El nombre de la marca en el idioma de la página: «Regalale Bitcoin», «Gift’em Bitcoin»…
  const BRAND = t('marca');
  const kind = pageKind(pathname);
  if (kind.kind === 'no_existe') return { title: `${t('noEncontrada.titulo')} · ${BRAND}`, description: null, canonical: null, robots: 'noindex', alternates: [] };
  if (kind.kind === 'privada' && /^\/medios(\/|$)/.test(pathname)) return { title: `${t('medios.ceja' as Key)} · ${BRAND}`, description: null, canonical: null, robots: 'noindex', alternates: [] };
  if (kind.kind === 'privada') return { title: BRAND, description: null, canonical: null, robots: 'noindex', alternates: [] };
  const k = SEO_KEY[kind.page];
  const name = t(`seo.${k}.titulo` as Key);
  const url = (l: 'es' | (typeof PREFIXED_LANGS)[number]) => `${SITE}${localizedPath(kind.page, l)}`;
  return {
    title: kind.page === '/' ? `${BRAND}: ${name}` : `${name} · ${BRAND}`,
    description: t(`seo.${k}.desc` as Key),
    canonical: mainnet ? url(kind.lang) : null,
    robots: mainnet ? null : 'noindex',
    alternates: mainnet ? [{ hreflang: 'es', href: url('es') }, ...PREFIXED_LANGS.map((l) => ({ hreflang: l, href: url(l) })), { hreflang: 'x-default', href: url('es') }] : [],
  };
}

function setAlternates(list: Head['alternates']): void {
  for (const el of document.head.querySelectorAll('link[rel="alternate"][hreflang]')) el.remove();
  for (const a of list) {
    const el = document.createElement('link');
    el.setAttribute('rel', 'alternate');
    el.setAttribute('hreflang', a.hreflang);
    el.setAttribute('href', a.href);
    document.head.appendChild(el);
  }
}

export function applyHead(pathname: string, t: (k: Key) => string, mainnet: boolean): void {
  const h = headFor(pathname, t, mainnet);
  document.title = h.title;
  // El nombre con que queda en la pantalla de inicio, el de la marca en este idioma.
  setMeta('name', 'application-name', t('marca'));
  setMeta('name', 'apple-mobile-web-app-title', t('marca'));
  if (h.description !== null) setMeta('name', 'description', h.description);
  setMeta('name', 'robots', h.robots);
  setCanonical(h.canonical);
  setAlternates(h.alternates);
}

/** La región de cada idioma para la vista previa (og:locale): el castellano es el de Argentina, con vos. */
export const OG_LOCALE: Readonly<Record<'es' | (typeof PREFIXED_LANGS)[number], string>> = { es: 'es_AR', en: 'en_US', pt: 'pt_BR', it: 'it_IT' };

export interface Social {
  /** Etiquetas Open Graph de la página, en el orden en que van al <head>. */
  readonly og: ReadonlyArray<{ readonly property: string; readonly content: string }>;
  /** Datos estructurados de la página (WebPage y, salvo la home, BreadcrumbList). */
  readonly jsonLd: object;
}

/**
 * La vista previa al compartir y los datos para buscadores de una página pública en mainnet
 * (pendientes del SEO, 3/12/2026). Solo la usa el prerender: quien arma la vista previa de un link
 * no corre JavaScript. La web vacía (links de regalo, listas, panel) sigue con la vista previa de
 * siempre, igual para todos: un link de regalo no muestra para quién es ni cuánto.
 */
export function socialFor(pathname: string, t: (k: Key) => string, mainnet: boolean): Social | null {
  const kind = pageKind(pathname);
  if (kind.kind !== 'publica' || !mainnet) return null;
  const h = headFor(pathname, t, mainnet);
  const url = h.canonical ?? `${SITE}${localizedPath(kind.page, kind.lang)}`;
  const lang = kind.lang;
  const og = [
    { property: 'og:site_name', content: t('marca') },
    { property: 'og:title', content: h.title },
    { property: 'og:description', content: h.description ?? '' },
    { property: 'og:url', content: url },
    { property: 'og:image:alt', content: t('seo.ogAlt') },
    { property: 'og:locale', content: OG_LOCALE[lang] },
    ...(['es', ...PREFIXED_LANGS] as const).filter((l) => l !== lang).map((l) => ({ property: 'og:locale:alternate', content: OG_LOCALE[l] })),
  ];
  const page = {
    '@type': 'WebPage',
    '@id': `${url}#page`,
    url,
    name: h.title,
    description: h.description,
    inLanguage: lang,
    isPartOf: { '@id': `${SITE}/#web` },
    publisher: { '@id': `${SITE}/#org` },
  };
  const graph: object[] = [page];
  if (kind.page !== '/') {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: t('marca'), item: `${SITE}${localizedPath('/', lang)}` },
        { '@type': 'ListItem', position: 2, name: t(`seo.${SEO_KEY[kind.page]}.titulo` as Key), item: url },
      ],
    });
  }
  return { og, jsonLd: { '@context': 'https://schema.org', '@graph': graph } };
}

/** El manifiesto de la app instalable de cada marca (marca.ts): cambia el nombre y dónde arranca. */
export const MANIFIESTO: Readonly<Record<'' | '-en' | '-pt', string>> = { '': '/site.webmanifest', '-en': '/site-en.webmanifest', '-pt': '/site-pt.webmanifest' };

/** Apunta el <link rel="manifest"> al de la marca del idioma de quien lee. */
export function applyManifest(sufijo: '' | '-en' | '-pt'): void {
  document.head.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.setAttribute('href', MANIFIESTO[sufijo]);
}
