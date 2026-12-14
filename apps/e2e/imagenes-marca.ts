// Genera las imágenes que llevan el nombre de la marca escrito, para las marcas del inglés
// («Gift’em Bitcoin») y del portugués («Gift em Bitcoin»), 10/12/2026:
//   - la imagen para compartir links (Open Graph, 1200×630), la de siempre y las de Navidad y Reyes:
//     og-en.jpg, og-pt.jpg, og-navidad-en.jpg, og-navidad-pt.jpg, og-reyes-en.jpg y og-reyes-pt.jpg;
//   - el logotipo de la franja naranja de los mails: mail/logo-naranja-en.png y mail/logo-naranja-pt.png.
// Las del castellano (og.jpg, og-navidad.jpg, og-reyes.jpg, mail/logo-naranja.png) no se tocan: las
// de Navidad y Reyes de acá están rehechas con el mismo diseño (no había script), cambiando solo
// los textos. Corre en Chromium, sin red:
//   node apps/e2e/imagenes-marca.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { svgLogo } from '../web/src/content/logo.ts';
import { marcaDe } from '../web/src/marca.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUBLIC = join(ROOT, 'apps/web/public');
const coin = readFileSync(join(PUBLIC, 'favicon.svg'), 'utf8').trim();
const font = (pkg: string, file: string) =>
  `data:font/woff2;base64,${readFileSync(join(ROOT, 'apps/web/node_modules/@fontsource', pkg, 'files', file)).toString('base64')}`;

const FONTS = `
@font-face { font-family: 'Bricolage Grotesque'; font-weight: 600; src: url(${font('bricolage-grotesque', 'bricolage-grotesque-latin-600-normal.woff2')}); }
@font-face { font-family: 'Bricolage Grotesque'; font-weight: 800; src: url(${font('bricolage-grotesque', 'bricolage-grotesque-latin-800-normal.woff2')}); }
@font-face { font-family: 'DM Sans'; font-weight: 500; src: url(${font('dm-sans', 'dm-sans-latin-500-normal.woff2')}); }
@font-face { font-family: 'DM Sans'; font-weight: 700; src: url(${font('dm-sans', 'dm-sans-latin-700-normal.woff2')}); }
@font-face { font-family: 'Caveat'; font-weight: 700; src: url(${font('caveat', 'caveat-latin-700-normal.woff2')}); }
body { margin: 0; }`;

type Idioma = 'en' | 'pt';
type Temporada = 'navidad' | 'reyes';

/** Los textos de cada imagen: los mismos de la home de cada idioma (i18n), sin vos ni tú. */
const TEXTOS: Readonly<Record<Idioma, { bajada: string; navidad: readonly [string, string]; reyes: readonly [string, string] }>> = {
  en: {
    bajada: 'A gift that’s truly yours the moment you open it.',
    navidad: ['Merry Christmas!', 'This Christmas, give a gift they’ll treasure for a long time.'],
    reyes: ['Happy Three Kings Day!', 'May the three wise men bring everyone lots of Bitcoin.'],
  },
  pt: {
    bajada: 'Um presente que, ao abrir, é seu de verdade.',
    navidad: ['Feliz Natal!', 'Neste Natal, dê um presente para guardar por muito tempo.'],
    reyes: ['Feliz Dia de Reis!', 'Que os três reis magos tragam muito Bitcoin para todos.'],
  },
};

/** El nombre en dos renglones: lo liviano (600) arriba y BITCOIN (800) abajo, de otro color. */
const nombre = (lang: Idioma, px: number, arriba: string, abajo: string) => {
  const m = marcaDe(lang);
  const a = m.logo.a.map((p, i) => `<span${i > 0 ? ' style="margin-left:0.2em"' : ''}>${p}</span>`).join('');
  return `<div style="font-family:'Bricolage Grotesque',sans-serif;font-weight:800;font-size:${px}px;line-height:0.95"><span style="font-weight:600;color:${arriba}">${a}</span><br><span style="color:${abajo}">${m.logo.b}</span></div>`;
};

/** Confeti: [x, y, ancho, alto, color, giro]. El mismo de og.jpg (imagenes.ts). */
const CONFETTI: ReadonlyArray<[number, number, number, number, string, number]> = [
  [60, 70, 22, 22, '#FFD23F', 0], [470, 40, 34, 14, '#FF5D8F', 28], [1120, 70, 18, 18, '#4CC9F0', 0],
  [600, 560, 30, 12, '#4CC9F0', -35], [40, 330, 16, 16, '#FFFFFF', 0], [1150, 520, 22, 22, '#FFFFFF', 0],
  [560, 230, 14, 14, '#1A1530', 0], [1080, 300, 32, 13, '#1A1530', -20], [700, 90, 16, 16, '#FF5D8F', 0],
  [90, 560, 30, 12, '#FFD23F', 60],
];
const confetti = CONFETTI.map(
  ([x, y, w, h, c, r]) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${w === h ? '50%' : `${h / 2}px`};background:${c};transform:rotate(${r}deg)"></div>`,
).join('');

const moneda = coin.replace(/^<svg[^>]*>|<\/svg>$/g, '').replace('fill="#FF8A1F"', 'fill="#FFD23F"');

/** Caja de regalo abierta con la moneda saltando; en Navidad y Reyes, con sus colores, gorro o corona. */
const caja = (t: Temporada | null, lado: number) => {
  const color = t === 'navidad' ? '#E63946' : t === 'reyes' ? '#8E5BD8' : '#FF5D8F';
  const rayos = t === null ? '#1A1530' : '#FFD23F';
  const gorro =
    t === 'navidad'
      ? '<g transform="translate(100 56) scale(0.86) translate(-110 -52) rotate(14 110 20)"><path d="M74 22 C80 -6 112 -16 136 -2 C148 6 152 20 155 33 C146 20 136 14 125 15 C121 19 110 22 95 23 Z" fill="#E63946" stroke="#1A1530" stroke-width="4" stroke-linejoin="round"/><rect x="69" y="15" width="70" height="15" rx="7.5" fill="#FFFFFF" stroke="#1A1530" stroke-width="4"/><circle cx="156" cy="35" r="9" fill="#FFFFFF" stroke="#1A1530" stroke-width="4"/></g>'
      : t === 'reyes'
        ? '<g transform="translate(100 56) scale(0.86) translate(-110 -52)"><path d="M80 20 L84 -6 L98 8 L110 -12 L122 8 L136 -6 L140 20 Z" fill="#FFD23F" stroke="#1A1530" stroke-width="4" stroke-linejoin="round"/><circle cx="84" cy="-7" r="4.5" fill="#E63946" stroke="#1A1530" stroke-width="2.5"/><circle cx="110" cy="-13" r="5" fill="#4CC9F0" stroke="#1A1530" stroke-width="2.5"/><circle cx="136" cy="-7" r="4.5" fill="#2A9D5C" stroke="#1A1530" stroke-width="2.5"/></g>'
        : '';
  const muerdago =
    t === 'navidad'
      ? '<g transform="translate(62 134) scale(0.8)"><path d="M0 0c6-9 18-9 21 0-7-1-9 6-21 0z" fill="#2A9D5C" stroke="#1A1530" stroke-width="2.5"/><path d="M0 0c-4-10 4-18 11-15-6 3-2 10-11 15z" fill="#2A9D5C" stroke="#1A1530" stroke-width="2.5"/><circle cx="1" cy="3" r="4.5" fill="#E63946" stroke="#1A1530" stroke-width="2"/><circle cx="8" cy="5" r="4.5" fill="#E63946" stroke="#1A1530" stroke-width="2"/></g>'
      : '';
  return `<svg width="${lado}" height="${lado * 1.15}" viewBox="0 -30 200 230" aria-hidden="true">
<path d="M58 40 l-14 -8 M54 64 l-16 0 M142 40 l14 -8 M146 64 l16 0" stroke="${rayos}" stroke-width="4" stroke-linecap="round" fill="none"/>
<g transform="${t === null ? 'rotate(-10 100 56) ' : ''}translate(66 22) scale(0.944)">${moneda}</g>${gorro}
<rect x="52" y="126" width="96" height="64" rx="5" fill="${color}" stroke="#1A1530" stroke-width="4"/>
<rect x="92" y="126" width="16" height="64" fill="#FFD23F" stroke="#1A1530" stroke-width="3"/>${muerdago}
<g transform="rotate(-14 44 122)"><rect x="40" y="100" width="120" height="26" rx="5" fill="${color}" stroke="#1A1530" stroke-width="4"/>
<rect x="92" y="100" width="16" height="26" fill="#FFD23F" stroke="#1A1530" stroke-width="3"/></g></svg>`;
};

/** La de siempre: naranja con confeti. */
const og = (lang: Idioma) => `<!doctype html><meta charset="utf-8"><style>${FONTS}</style>
<div style="position:relative;width:1200px;height:630px;overflow:hidden;background:#FF8A1F;color:#1A1530;font-family:'DM Sans',sans-serif">
${confetti}
<div style="position:absolute;left:80px;top:96px;width:640px;display:flex;flex-direction:column;gap:26px">
  ${nombre(lang, 96, '#1A1530', '#FFFFFF')}
  <div style="font-size:36px;font-weight:500;line-height:1.25;max-width:600px">${TEXTOS[lang].bajada}</div>
  <div style="align-self:flex-start;margin-top:22px;padding:14px 26px;border-radius:999px;background:#1A1530;color:#FFD23F;font-weight:700;font-size:30px">${marcaDe(lang).dominio}</div>
</div>
<div style="position:absolute;right:50px;top:26px">${caja(null, 430)}</div>
</div>`;

const copo = (x: number, y: number, r: number) =>
  `<g transform="translate(${x} ${y})" stroke="#FFFFFF" stroke-opacity="0.8" stroke-width="${r / 4}" stroke-linecap="round"><path d="M0 ${-r}V${r}M${-r * 0.87} ${-r / 2}L${r * 0.87} ${r / 2}M${-r * 0.87} ${r / 2}L${r * 0.87} ${-r / 2}"/></g>`;
const estrella = (x: number, y: number, r: number) =>
  `<path transform="translate(${x} ${y})" d="M0 ${-r}L${r / 4} ${-r / 4} ${r} 0 ${r / 4} ${r / 4} 0 ${r}${-r / 4} ${r / 4}${-r} 0${-r / 4} ${-r / 4}Z" fill="#FFD23F"/>`;
const PUNTOS: ReadonlyArray<[number, number, number]> = [
  [60, 40, 5], [430, 60, 4], [700, 30, 6], [980, 40, 3], [1150, 70, 5], [40, 330, 6], [680, 250, 4], [520, 578, 3], [640, 590, 4], [290, 600, 4], [1060, 600, 4], [1160, 520, 7],
];

/** Navidad (verde, con copos) y Reyes (azul noche, con una estrella): el nombre en blanco y naranja. */
const ogTemporada = (lang: Idioma, t: Temporada) => {
  const [saludo, bajada] = TEXTOS[lang][t];
  const fondo = t === 'navidad' ? 'radial-gradient(ellipse 75% 95% at 74% 50%, #1B6746 0%, #145639 45%, #0B3A26 100%)' : 'radial-gradient(ellipse 75% 95% at 74% 50%, #29296A 0%, #20205A 45%, #121236 100%)';
  const cielo = `<svg width="1200" height="630" viewBox="0 0 1200 630" style="position:absolute;left:0;top:0" aria-hidden="true">
${PUNTOS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#FFFFFF" fill-opacity="0.9"/>`).join('')}
${t === 'navidad' ? copo(600, 120, 15) : estrella(640, 108, 34)}${copo(1110, 290, 14)}${copo(730, 520, 12)}${copo(110, 560, 12)}</svg>`;
  return `<!doctype html><meta charset="utf-8"><style>${FONTS}</style>
<div style="position:relative;width:1200px;height:630px;overflow:hidden;background:${fondo};color:#FFFFFF;font-family:'DM Sans',sans-serif">
${cielo}
<div style="position:absolute;left:80px;top:58px;width:660px">
  <div style="font-family:'Caveat',cursive;font-weight:700;font-size:56px;line-height:1;color:#FFD23F;transform:rotate(-4deg);transform-origin:left bottom;margin-bottom:10px">${saludo}</div>
  ${nombre(lang, 108, '#FFFFFF', '#FF8A1F')}
  <div style="margin-top:34px;font-size:34px;font-weight:500;line-height:1.35;max-width:560px">${bajada}</div>
  <div style="display:inline-block;margin-top:14px;padding:15px 30px;border-radius:999px;background:#FF8A1F;color:#1A1530;font-weight:700;font-size:30px">${marcaDe(lang).dominio}</div>
</div>
<div style="position:absolute;left:707px;top:16px">${caja(t, 466)}</div>
</div>`;
};

/** El logotipo de los mails: 480×70 (se muestra a 240×35), a la izquierda, con el fondo transparente. */
const logoMail = (lang: Idioma) =>
  `<!doctype html><meta charset="utf-8"><style>body{margin:0}</style>
<div style="width:480px;height:70px">${svgLogo('naranja', marcaDe(lang).id).replace(/width="[\d.]+" height="[\d.]+">/, 'height="70" style="display:block">')}</div>`;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium' });
const shoot = async (html: string, w: number, h: number, out: string, type: 'png' | 'jpeg' = 'png') => {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  writeFileSync(join(PUBLIC, out), await page.screenshot({ type, ...(type === 'jpeg' ? { quality: 88 } : { omitBackground: true }) }));
  await page.close();
  console.log(`OK: ${out}`);
};

for (const lang of ['en', 'pt'] as const) {
  await shoot(og(lang), 1200, 630, `og-${lang}.jpg`, 'jpeg');
  await shoot(ogTemporada(lang, 'navidad'), 1200, 630, `og-navidad-${lang}.jpg`, 'jpeg');
  await shoot(ogTemporada(lang, 'reyes'), 1200, 630, `og-reyes-${lang}.jpg`, 'jpeg');
  await shoot(logoMail(lang), 480, 70, `mail/logo-naranja-${lang}.png`);
}
await browser.close();
