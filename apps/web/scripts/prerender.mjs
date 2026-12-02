// Prerender de las páginas públicas (handoff SEO, 2/12/2026). Uso: node scripts/prerender.mjs <dist>
// Toma el index.html compilado (la web vacía), lo guarda como app.html y 404.html, y escribe el HTML
// de cada página pública en cada idioma: index.html (la home), por-que.html, en/index.html,
// en/por-que.html…
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const dist = resolve(process.argv[2] ?? 'dist');
const ssr = resolve(process.argv[3] ?? 'dist-ssr');
// Lo mínimo del navegador que la web lee al cargarse y al dibujar (lo demás corre en efectos, que
// acá no corren). Castellano de Argentina, para que salga con vos.
function memoryStorage() {
  const m = new Map();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}
// La fecha del prerender es la del commit (o SOURCE_DATE_EPOCH): el año del pie y la ocasión de
// temporada salen siempre iguales para el mismo commit, y la huella del sitio se puede reproducir.
// En el navegador, la página se vuelve a dibujar con la fecha de hoy.
const epoch = Number(process.env.SOURCE_DATE_EPOCH ?? execFileSync('git', ['log', '-1', '--format=%ct'], { encoding: 'utf8' }).trim()) * 1000;
if (!Number.isFinite(epoch) || epoch <= 0) throw new Error('Sin fecha del commit para el prerender.');
const RealDate = Date;
class BuildDate extends RealDate {
  constructor(...args) {
    super(...(args.length === 0 ? [epoch] : args));
  }
  static now() {
    return epoch;
  }
}
globalThis.Date = BuildDate;

const location = { pathname: '/', search: '', hash: '', hostname: 'regalalebitcoin.com', origin: 'https://regalalebitcoin.com', href: 'https://regalalebitcoin.com/', protocol: 'https:', host: 'regalalebitcoin.com' };
const noop = () => {};
globalThis.window = { location, history: { replaceState: noop, pushState: noop, state: null }, matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }), addEventListener: noop, removeEventListener: noop };
globalThis.location = location;
globalThis.localStorage = memoryStorage();
globalThis.sessionStorage = memoryStorage();
Object.defineProperty(globalThis, 'navigator', { value: { languages: ['es-AR'], language: 'es-AR', userAgent: '', maxTouchPoints: 0 }, configurable: true });

const { renderPage, PUBLIC_PAGES, PREFIXED_LANGS, localizedPath, localizeHref } = await import(pathToFileURL(join(ssr, 'prerender.js')).href);

const shell = readFileSync(join(dist, 'index.html'), 'utf8');
if (!shell.includes('<div id="app"></div>')) throw new Error('index.html no es la web vacía: ¿ya se prerenderizó?');
writeFileSync(join(dist, 'app.html'), shell);
writeFileSync(join(dist, '404.html'), shell);

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
for (const lang of ['es', ...PREFIXED_LANGS]) {
  for (const page of PUBLIC_PAGES) {
    const path = localizedPath(page, lang);
    const { html: raw, head } = renderPage(path, lang);
    // Los links a páginas públicas, al mismo idioma (los componentes los escriben en castellano).
    const html = raw.replace(/href="(\/[^"]*)"/g, (_, href) => `href="${localizeHref(href.replace(/&amp;/g, '&'), lang).replace(/&/g, '&amp;')}"`);
    let out = shell.replace('<div id="app"></div>', `<div id="app">${html}</div>`).replace('<html lang="es">', `<html lang="${lang}">`);
    out = out.replace(/<title>[^<]*<\/title>/, `<title>${esc(head.title)}</title>`);
    if (head.description !== null) out = out.replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(head.description)}" />`);
    const extra = [
      head.canonical === null ? '' : `<link rel="canonical" href="${esc(head.canonical)}" />`,
      ...head.alternates.map((a) => `<link rel="alternate" hreflang="${esc(a.hreflang)}" href="${esc(a.href)}" />`),
      head.robots === null ? '' : `<meta name="robots" content="${esc(head.robots)}" />`,
    ].filter(Boolean).join('\n    ');
    if (extra !== '') out = out.replace('</head>', `    ${extra}\n  </head>`);
    const file = path.endsWith('/') ? `${path.slice(1)}index.html` : `${path.slice(1)}.html`;
    mkdirSync(dirname(join(dist, file)), { recursive: true });
    writeFileSync(join(dist, file), out);
    console.log(`prerender: ${path} → ${file} (${html.length} caracteres)`);
  }
}
