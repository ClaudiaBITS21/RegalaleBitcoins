// giftembitcoin.com en un sitio de Firebase propio (handoff 21/12/2026): misma web que mainnet, con
// las páginas públicas sin prefijo en inglés, y las dos webs se publican siempre juntas.
import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { localizedPath, PUBLIC_PAGES } from '../src/rutas.ts';
// @ts-expect-error: script de compilación en JavaScript, sin tipos.
import { archivoDe, armarGiftem } from '../scripts/giftem.mjs';

const raiz = new URL('../../../', import.meta.url);
type Sitio = Record<string, unknown> & { target: string; public: string };
const hosting = (JSON.parse(readFileSync(new URL('firebase.json', raiz), 'utf8')) as { hosting: Sitio[] }).hosting;

test('firebase.json: giftem es igual a mainnet salvo target y public', () => {
  const mainnet = hosting.find((h) => h.target === 'mainnet');
  const giftem = hosting.find((h) => h.target === 'giftem');
  assert.ok(mainnet !== undefined && giftem !== undefined);
  assert.equal(giftem.public, 'apps/web/dist-giftem');
  const sin = ({ target: _t, public: _p, ...resto }: Sitio) => resto;
  assert.deepEqual(sin(giftem), sin(mainnet));
});

test('.firebaserc: el destino giftem es el sitio giftembitcoin', () => {
  const rc = JSON.parse(readFileSync(new URL('.firebaserc', raiz), 'utf8')) as { targets: Record<string, { hosting: Record<string, string[]> }> };
  const destinos = rc.targets['regalalebitcoins']!.hosting;
  assert.deepEqual(destinos['giftem'], ['giftembitcoin']);
  assert.deepEqual(destinos['mainnet'], ['regalalebitcoins']);
});

test('deploy.yml: un solo comando publica mainnet y giftem, y se comprueba que coincidan', () => {
  const wf = readFileSync(new URL('.github/workflows/deploy.yml', raiz), 'utf8');
  const deploys = wf.split('\n').filter((l) => /firebase-tools@[^ ]+ deploy /.test(l));
  assert.equal(deploys.length, 1);
  assert.match(deploys[0]!, /--only hosting:mainnet,hosting:giftem /);
  assert.match(wf, /giftembitcoin\.com\/version\.json/);
  assert.match(wf, /regalalebitcoin\.com\/version\.json/);
});

function archivos(d: string): string[] {
  return readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? archivos(p) : [p];
  });
}

test('scripts/giftem.mjs: las páginas públicas sin prefijo quedan en inglés y lo demás, idéntico', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'giftem-'));
  try {
    const dist = join(tmp, 'dist');
    const escribir = (f: string, s: string) => {
      mkdirSync(dirname(join(dist, f)), { recursive: true });
      writeFileSync(join(dist, f), s);
    };
    const en = '<html lang="en"><meta property="og:site_name" content="Gift’em Bitcoin" /><meta property="og:image" content="https://regalalebitcoin.com/og-navidad-en.jpg" />';
    for (const p of PUBLIC_PAGES) {
      escribir(archivoDe(localizedPath(p, 'es')), `es ${p}`);
      escribir(archivoDe(localizedPath(p, 'en')), `${en} ${p}`);
      escribir(archivoDe(localizedPath(p, 'pt')), `pt ${p}`);
    }
    escribir('assets/app-abc123.js', 'console.log(1)');
    escribir('app.html', 'web vacía');
    escribir('version.json', '{"commit":"x"}');
    const salida = join(tmp, 'giftem');
    armarGiftem(dist, salida, PUBLIC_PAGES, localizedPath);

    const esperados = new Map(PUBLIC_PAGES.map((p) => [archivoDe(localizedPath(p, 'es')), archivoDe(localizedPath(p, 'en'))]));
    assert.equal(esperados.get('index.html'), 'en/index.html');
    assert.equal(esperados.get('listas/nueva.html'), 'en/listas/nueva.html');
    const enDist = archivos(dist).map((p) => relative(dist, p)).sort();
    assert.deepEqual(archivos(salida).map((p) => relative(salida, p)).sort(), enDist);
    for (const f of enDist) {
      const origen = esperados.get(f) ?? f;
      assert.deepEqual(readFileSync(join(salida, f)), readFileSync(join(dist, origen)), f);
    }
    assert.ok(readFileSync(join(salida, 'index.html'), 'utf8').startsWith(en));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('scripts/giftem.mjs: falla si una página pública no tiene versión en inglés o la marca no es la de inglés', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'giftem-'));
  try {
    const dist = join(tmp, 'dist');
    mkdirSync(join(dist, 'en'), { recursive: true });
    writeFileSync(join(dist, 'index.html'), 'es');
    writeFileSync(join(dist, 'precios.html'), 'es');
    writeFileSync(join(dist, 'en/index.html'), '<html lang="en">sin marca');
    assert.throws(() => armarGiftem(dist, join(tmp, 'g'), ['/', '/precios'], localizedPath), /precios\.html no tiene versión en inglés/);
    assert.throws(() => armarGiftem(dist, join(tmp, 'g'), ['/'], localizedPath), /og:site_name/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
