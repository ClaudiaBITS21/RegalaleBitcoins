// Prerender de las páginas públicas (handoff SEO, 2/12/2026). Uso: node scripts/prerender.mjs <dist>
// Toma el index.html compilado (la web vacía), lo guarda como app.html y 404.html, y escribe el HTML
// de cada página pública en cada idioma: index.html (la home), por-que.html, en/index.html,
// en/por-que.html…
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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

const compiled = readFileSync(join(dist, 'index.html'), 'utf8');
if (!compiled.includes('<div id="app"></div>')) throw new Error('index.html no es la web vacía: ¿ya se prerenderizó?');
// Las dos fuentes del primer vistazo (el texto y los títulos), precargadas: el texto ya viene en el
// HTML y así no cambia de letra mientras carga (pendientes del SEO, 3/12/2026).
const assets = readdirSync(join(dist, 'assets'));
const preloads = [/^dm-sans-latin-400-normal-.*\.woff2$/, /^bricolage-grotesque-latin-800-normal-.*\.woff2$/].map((re) => {
  const f = assets.filter((a) => re.test(a));
  if (f.length !== 1) throw new Error(`Fuente para precargar: ${re} da ${f.length} archivos.`);
  return `<link rel="preload" href="/assets/${f[0]}" as="font" type="font/woff2" crossorigin />`;
});
const shell = compiled.replace('</head>', `  ${preloads.join('\n    ')}\n  </head>`);
// La web vacía (panel, regalos, listas, cupones…) y el 404 no se indexan nunca, aunque el buscador
// no corra JavaScript. Si desde ahí se pasa a una página pública, la web saca el noindex.
const noindex = shell.replace('<meta name="referrer" content="no-referrer" />', '<meta name="referrer" content="no-referrer" />\n    <meta name="robots" content="noindex" />');
if (noindex === shell) throw new Error('No encontré dónde poner el noindex de la web vacía.');
writeFileSync(join(dist, 'app.html'), noindex);
writeFileSync(join(dist, '404.html'), noindex);

// La propuesta para medios (/medios/CODIGO, 6/12/2026): la web vacía (sin indexar), con su propia vista
// previa al compartir el link: título, descripción e imagen. WhatsApp, X y Telegram no corren
// JavaScript: tiene que estar en el HTML.
{
  const titulo = 'Ayudá a tu audiencia a regalar bitcoin';
  const desc = 'Regalale Bitcoin es la mejor forma de regalar Bitcoin. Te proponemos que la pruebes y, si te convence, la compartas con un código propio.';
  const alt = 'Una pantalla con una caja de regalo y una moneda de bitcoin adentro, y un micrófono: propuesta de Regalale Bitcoin para tu programa';
  const medios = noindex
    .replace(/<title>[^<]*<\/title>/, '<title>Propuesta para tu programa · Regalale Bitcoin</title>')
    .replace(/(<meta (?:property="og|name="twitter):title" content=")[^"]*"/g, `$1${titulo}"`)
    .replace(/(<meta (?:property="og|name="twitter):description" content=")[^"]*"/g, `$1${desc}"`)
    .replace(/(<meta (?:property="og|name="twitter):image" content="[^"]*\/)og[^"/]*\.jpg"/g, '$1og-medios.jpg"')
    .replace(/(<meta (?:property="og|name="twitter):image:alt" content=")[^"]*"/g, `$1${alt}"`);
  for (const p of [`og:title" content="${titulo}"`, `twitter:title" content="${titulo}"`, '/og-medios.jpg" />']) {
    if (!medios.includes(p)) throw new Error(`medios.html: falta ${p}`);
  }
  if ((medios.match(/og-medios\.jpg/g) ?? []).length !== 2) throw new Error('medios.html: la imagen no quedó en og y twitter');
  writeFileSync(join(dist, 'medios.html'), medios);
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
for (const lang of ['es', ...PREFIXED_LANGS]) {
  for (const page of PUBLIC_PAGES) {
    const path = localizedPath(page, lang);
    const { html: raw, head, social, marca, sinJavascript } = renderPage(path, lang);
    // Los links a páginas públicas, al mismo idioma (los componentes los escriben en castellano).
    const html = raw.replace(/href="(\/[^"]*)"/g, (_, href) => `href="${localizeHref(href.replace(/&amp;/g, '&'), lang).replace(/&/g, '&amp;')}"`);
    let out = shell.replace('<div id="app"></div>', `<div id="app">${html}</div>`).replace('<html lang="es">', `<html lang="${lang}">`);
    out = out.replace(/<title>[^<]*<\/title>/, `<title>${esc(head.title)}</title>`);
    // El aviso para quien tiene JavaScript apagado, en el idioma de la página.
    if (!/<noscript>[^<]*<\/noscript>/.test(out)) throw new Error(`${path}: falta el <noscript> en la plantilla`);
    out = out.replace(/<noscript>[^<]*<\/noscript>/, `<noscript>${esc(sinJavascript)}</noscript>`);
    // La marca del idioma (src/marca.ts; en inglés «Gift’em Bitcoin», en portugués «Gift em Bitcoin»):
    // el nombre de la app instalada, su manifiesto y la imagen de la vista previa, que lleva el
    // logotipo escrito (og-en.jpg, og-navidad-pt.jpg…).
    if (marca.sufijo !== '') {
      const antes = out;
      out = out
        .replace(/(<meta (?:name="(?:application-name|apple-mobile-web-app-title)"|property="og:site_name") content=")[^"]*"/g, (_, a) => `${a}${esc(marca.nombre)}"`)
        .replace('<link rel="manifest" href="/site.webmanifest" />', `<link rel="manifest" href="${marca.manifiesto}" />`)
        .replace(/(<meta (?:property="og|name="twitter):image" content="[^"]*\/og[^"/.]*)\.jpg"/g, (_, a) => `${a}${marca.sufijo}.jpg"`);
      for (const p of [`<meta name="application-name" content="${esc(marca.nombre)}"`, `<meta property="og:site_name" content="${esc(marca.nombre)}"`, `href="${marca.manifiesto}"`]) if (!out.includes(p)) throw new Error(`${path}: falta ${p}`);
      if ((out.match(new RegExp(`og[^"/.]*${marca.sufijo}\\.jpg"`, 'g')) ?? []).length !== 2) throw new Error(`${path}: la imagen de la marca no quedó en og y twitter`);
      if (out === antes) throw new Error(`${path}: no se aplicó la marca`);
    }
    if (head.description !== null) out = out.replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(head.description)}" />`);
    if (social !== null) {
      // Vista previa propia de cada página pública, en su idioma: título, descripción, dirección y región.
      for (const { property, content } of social.og) {
        const re = new RegExp(`<meta property="${property}" content="[^"]*" />`);
        if (property !== 'og:locale:alternate' && re.test(out)) out = out.replace(re, () => `<meta property="${property}" content="${esc(content)}" />`);
      }
      const added = social.og.filter(({ property }) => property === 'og:url' || property === 'og:locale:alternate');
      out = out.replace('<meta property="og:locale"', () => `${added.map(({ property, content }) => `<meta property="${property}" content="${esc(content)}" />`).join('\n    ')}\n    <meta property="og:locale"`);
      // Lo mismo para X, que lee sus propias etiquetas (twitter:*) antes que las og:.
      for (const [name, property] of [['twitter:title', 'og:title'], ['twitter:description', 'og:description'], ['twitter:image:alt', 'og:image:alt']]) {
        const content = social.og.find((o) => o.property === property).content;
        const re = new RegExp(`<meta name="${name}" content="[^"]*" />`);
        if (!re.test(out)) throw new Error(`${path}: falta ${name} en la plantilla`);
        out = out.replace(re, () => `<meta name="${name}" content="${esc(content)}" />`);
      }
      for (const p of ['og:title', 'og:description', 'og:url', 'og:locale']) if (!out.includes(`<meta property="${p}" content="${esc(social.og.find((o) => o.property === p).content)}" />`)) throw new Error(`${path}: falta ${p}`);
    }
    const extra = [
      // Datos de la página para buscadores. JSON-LD no se ejecuta: la CSP no lo afecta. `<` escapado
      // para que ningún texto pueda cerrar el <script>.
      social === null ? '' : `<script type="application/ld+json">${JSON.stringify(social.jsonLd).replace(/</g, '\\u003c')}</script>`,
      head.canonical === null ? '' : `<link rel="canonical" href="${esc(head.canonical)}" />`,
      ...head.alternates.map((a) => `<link rel="alternate" hreflang="${esc(a.hreflang)}" href="${esc(a.href)}" />`),
      head.robots === null ? '' : `<meta name="robots" content="${esc(head.robots)}" />`,
    ].filter(Boolean).join('\n    ');
    if (extra !== '') out = out.replace('</head>', () => `    ${extra}\n  </head>`);
    const file = path.endsWith('/') ? `${path.slice(1)}index.html` : `${path.slice(1)}.html`;
    mkdirSync(dirname(join(dist, file)), { recursive: true });
    writeFileSync(join(dist, file), out);
    console.log(`prerender: ${path} → ${file} (${html.length} caracteres)`);
  }
}
