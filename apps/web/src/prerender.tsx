import { renderToString } from 'preact-render-to-string';
import { App } from './app.tsx';
import { ALLOW_MAINNET } from './config.ts';
import { translate } from './i18n/index.ts';
import { marcaDe } from './marca.ts';
import { headFor, MANIFIESTO, socialFor } from './meta.ts';

// Prerender de las páginas públicas (handoff SEO, 2/12/2026): corre en Node al compilar, no en el
// navegador. Arma el HTML de cada página en cada idioma (el castellano, con vos), sin datos de la API, sin fecha y
// sin nada al azar, así el sitio sigue dando la misma huella. En el navegador, la web vuelve a
// dibujar la página con el idioma, el trato y los datos de quien la abre.

export { localizedPath, localizeHref, PREFIXED_LANGS, PUBLIC_PAGES } from './rutas.ts';
import type { PageLang } from './rutas.ts';

/**
 * El HTML de una página. El navegador simulado (scripts/prerender.mjs) se instala antes de cargar
 * este módulo, porque hay módulos que leen la dirección al cargarse.
 */
export function renderPage(
  path: string,
  lang: PageLang = 'es',
): { html: string; head: ReturnType<typeof headFor>; social: ReturnType<typeof socialFor>; marca: { nombre: string; sufijo: string; manifiesto: string }; sinJavascript: string } {
  const loc = (globalThis as unknown as { location: { pathname: string; href: string } }).location;
  loc.pathname = path;
  loc.href = `https://regalalebitcoin.com${path}`;
  const html = renderToString(<App fixed={{ path, lang, trato: 'vos' }} />);
  const t = (k: Parameters<typeof translate>[1]) => translate(lang, k, undefined, 'vos');
  const marca = marcaDe(lang, 'vos');
  return { html, head: headFor(path, t, ALLOW_MAINNET), social: socialFor(path, t, ALLOW_MAINNET), marca: { nombre: marca.nombre, sufijo: marca.sufijo, manifiesto: MANIFIESTO[marca.sufijo] }, sinJavascript: t('sinJavascript') };
}
