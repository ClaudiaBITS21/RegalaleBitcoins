import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { HOME_SEASON } from './src/content/temporadaHome.ts';
import { localizedPath, PREFIXED_LANGS, PUBLIC_PAGES, SITE } from './src/rutas.ts';

const MAINNET = process.env.VITE_ALLOW_MAINNET === 'autorizado';

// Dirección pública para las vistas previas de links (og:image tiene que ser absoluta): en
// mainnet, regalalebitcoin.com; en la red de prueba, su sitio de Firebase.
process.env.VITE_PUBLIC_URL ??= MAINNET ? SITE : 'https://regalalebitcoins-signet.web.app';
// La imagen de la vista previa sigue a la temporada de la home (og-navidad.jpg, og-reyes.jpg u og.jpg).
process.env.VITE_OG_IMAGE = HOME_SEASON === null ? 'og.jpg' : `og-${HOME_SEASON}.jpg`;

/**
 * Para los buscadores (handoff SEO, 2/12/2026): robots.txt y sitemap.xml según la red (la de
 * prueba no se indexa). El 404.html y
 * las páginas prerenderizadas los arma scripts/prerender.mjs. Sin fechas en el sitemap: así el build sigue dando la misma huella.
 */
function buscadores(): Plugin {
  let outDir = 'dist';
  return {
    name: 'regalale-buscadores',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    closeBundle() {
      const robots = MAINNET ? `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n';
      writeFileSync(join(outDir, 'robots.txt'), robots);
      if (MAINNET) {
        // Cada página con sus cuatro idiomas (hreflang), como pide Google para sitios multilingües.
        const langs = ['es', ...PREFIXED_LANGS] as const;
        const alt = (p: (typeof PUBLIC_PAGES)[number]) =>
          [...langs.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${localizedPath(p, l)}"/>`), `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${p}"/>`].join('\n');
        const urls = PUBLIC_PAGES.flatMap((p) => langs.map((l) => `  <url>\n    <loc>${SITE}${localizedPath(p, l)}</loc>\n${alt(p)}\n  </url>`)).join('\n');
        writeFileSync(join(outDir, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`);
      }
    },
  };
}

export default defineConfig({
  plugins: [buscadores()],
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  server: {
    port: 5173,
    // En desarrollo la API corre aparte; en producción comparten origen.
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
  build: {
    target: 'es2022',
    // Sin módulos inline ni "data:" en el JS: todo sale de archivos del mismo origen.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    // Cupones (solo admins) tiene su propia entrada: otro manifest, para instalarla aparte en el celular.
    rollupOptions: { input: { main: 'index.html', cupones: 'cupones.html' } },
  },
});
