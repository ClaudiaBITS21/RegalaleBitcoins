import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { localizedPath, localizeHref, pageKind, PREFIXED_LANGS, PUBLIC_PAGES, splitLang } from '../src/rutas.ts';
import { languageRedirect, offeredLang, visitLang } from '../src/idiomaUrl.ts';

// Lo que la web reconoce como página y lo que Firebase le manda (handoff SEO, 2/12/2026): una
// página que la web conoce no puede terminar en el 404 de Firebase, y viceversa.
const hosting = (
  JSON.parse(readFileSync(new URL('../../../firebase.json', import.meta.url), 'utf8')) as {
    hosting: Array<{ target: string; redirects?: Array<{ regex: string; destination: string; type: number }>; rewrites: Array<{ source?: string; regex?: string }> }>;
  }
).hosting;

/** La redirección de Firebase para esta dirección, si hay (RE2: (?P<x>…) es (?<x>…) en JavaScript). */
function redirectOf(target: string, path: string): string | null {
  for (const r of hosting.find((h) => h.target === target)!.redirects ?? []) {
    const m = new RegExp(r.regex.replace(/\(\?P</g, '(?<')).exec(path);
    if (m !== null) return r.destination.replace(/:(\w+)/g, (_, g: string) => m.groups?.[g] ?? '');
  }
  return null;
}

function servedByWeb(target: string, path: string): boolean {
  const to = redirectOf(target, path);
  if (to !== null) return servedByWeb(target, to);
  if (path === '/' || path === '/cupones' || /^\/(en|pt|it)\/$/.test(path)) return true; // archivos: index.html y <idioma>/index.html
  const site = hosting.find((h) => h.target === target)!;
  if (target === 'mainnet' && /^\/(r|c)\//.test(path)) return true; // la API sirve la web con su vista previa
  return site.rewrites.some((r) => (r.regex !== undefined && new RegExp(r.regex).test(path)) || r.source === path);
}

const SAMPLES = [
  ...PUBLIC_PAGES,
  '/por-que/',
  '/en/por-que/',
  '/it/listas/nueva/',
  '/panel/',
  '/aporte',
  '/panel',
  '/admin',
  '/abrir',
  '/vincular',
  '/comprar',
  '/arrepentimiento',
  '/r/AAAAAAAAAAAAAAAAAAAAAA',
  '/r/AAAAAAAAAAAAAAAAAAAAAA/que-hago',
  '/l/AAAAAAAAAAAAAAAAAAAAAA',
  '/c/K7M2P',
  '/invitacion/E2EINVITA',
  '/de/coincaex',
  '/medios',
  '/medios/PODCASTBTC',
  '/medios/podcast-btc',
  '/no-existe',
  '/regalar/otra-cosa',
  '/r/corto',
  '/wp-admin',
  '/en/',
  '/pt/por-que',
  '/it/listas/nueva',
  '/en/precios',
  '/en/panel',
  '/pt/r/AAAAAAAAAAAAAAAAAAAAAA',
  '/fr/por-que',
];

describe('rutas: la web y Firebase coinciden', () => {
  for (const target of ['mainnet', 'signet']) {
    it(`${target}: toda página conocida llega a la web y lo desconocido no`, () => {
      for (const p of SAMPLES) {
        // En mainnet /r/… y /c/… van a la API (vista previa del link): lo mal formado lo resuelve la web.
        if (target === 'mainnet' && /^\/(r|c)\//.test(p) && pageKind(p).kind === 'no_existe') continue;
        const known = pageKind(p).kind !== 'no_existe';
        assert.equal(servedByWeb(target, p), known, `${target} ${p}`);
      }
    });
  }
  it('cada página pública tiene su HTML prerenderizado', () => {
    for (const target of ['mainnet', 'signet']) {
      const rw = hosting.find((h) => h.target === target)!.rewrites as Array<{ source?: string; destination?: string }>;
      for (const l of ['es', ...PREFIXED_LANGS] as const) {
        for (const page of PUBLIC_PAGES.filter((x) => x !== '/')) {
          const p = localizedPath(page, l);
          assert.equal(rw.find((r) => r.source === p)?.destination, `${p}.html`, `${target} ${p}`);
        }
      }
    }
  });
  it('la barra final de una página pública redirige (301) a su dirección canónica; nada más', () => {
    for (const target of ['mainnet', 'signet']) {
      for (const l of ['es', ...PREFIXED_LANGS] as const) {
        for (const page of PUBLIC_PAGES.filter((x) => x !== '/')) {
          const p = localizedPath(page, l);
          assert.equal(redirectOf(target, `${p}/`), p, `${target} ${p}/`);
          assert.equal(redirectOf(target, p), null, `${target} ${p}`);
        }
      }
      for (const p of ['/', '/en/', '/panel/', '/r/AAAAAAAAAAAAAAAAAAAAAA/', '/fr/por-que/', '/en/panel/']) assert.equal(redirectOf(target, p), null, `${target} ${p}`);
      assert.ok((hosting.find((h) => h.target === target)!.redirects ?? []).every((r) => r.type === 301));
    }
  });
  it('lo público es público, lo de una persona no se indexa', () => {
    assert.equal(pageKind('/por-que/').kind, 'publica');
    assert.equal(pageKind('/panel').kind, 'privada');
    assert.equal(pageKind('/r/AAAAAAAAAAAAAAAAAAAAAA').kind, 'privada');
    assert.equal(pageKind('/no-existe').kind, 'no_existe');
  });
});

describe('idioma en la dirección (SEO bloque 3, 2/12/2026)', () => {
  it('prefijo y dirección de cada idioma', () => {
    assert.deepEqual(splitLang('/en/por-que'), { lang: 'en', rest: '/por-que' });
    assert.deepEqual(splitLang('/pt/'), { lang: 'pt', rest: '/' });
    assert.deepEqual(splitLang('/pt'), { lang: 'pt', rest: '/' });
    assert.deepEqual(splitLang('/por-que'), { lang: null, rest: '/por-que' });
    assert.equal(localizedPath('/', 'it'), '/it/');
    assert.equal(localizedPath('/precios', 'es'), '/precios');
    assert.deepEqual(pageKind('/en/precios'), { kind: 'publica', page: '/precios', lang: 'en' });
    assert.equal(pageKind('/en/panel').kind, 'no_existe');
  });
  it('los links a páginas públicas siguen el idioma; los demás, no', () => {
    assert.equal(localizeHref('/precios?cupon=X#a', 'pt'), '/pt/precios?cupon=X#a');
    assert.equal(localizeHref('/', 'en'), '/en/');
    assert.equal(localizeHref('/panel', 'en'), '/panel');
    assert.equal(localizeHref('/en/precios', 'pt'), '/en/precios');
    assert.equal(localizeHref('/precios', 'es'), '/precios');
    assert.equal(localizeHref('https://x.test/precios', 'en'), 'https://x.test/precios');
  });
  it('a su versión: con ?l= o con un idioma elegido; nunca solo por el navegador', () => {
    assert.equal(languageRedirect('/precios', '?l=en&cupon=X', null), '/en/precios?cupon=X');
    assert.equal(languageRedirect('/precios', '?l=es-tu', 'en'), null);
    assert.equal(languageRedirect('/', '', 'pt'), '/pt/');
    assert.equal(languageRedirect('/', '', 'es-tu'), null);
    assert.equal(languageRedirect('/', '', null), null);
    assert.equal(languageRedirect('/en/precios', '', 'pt'), null);
    assert.equal(languageRedirect('/panel', '', 'pt'), null);
    assert.equal(visitLang('/it/por-que', null), 'it');
    assert.equal(visitLang('/panel', 'en'), 'en');
    assert.equal(visitLang('/panel', 'es-tu'), 'es');
  });
  it('el aviso: solo a quien tiene el navegador en otro idioma y no eligió', () => {
    assert.equal(offeredLang(null, ['en-US'], false), 'en');
    assert.equal(offeredLang(null, ['pt-BR', 'en'], false), 'pt');
    assert.equal(offeredLang(null, ['es-MX'], false), null);
    assert.equal(offeredLang(null, ['fr-FR'], false), null);
    assert.equal(offeredLang('es', ['en-US'], false), null);
    assert.equal(offeredLang(null, ['en-US'], true), null);
  });
});

describe('propuesta para medios (6/12/2026)', () => {
  it('no se indexa: es una página para mandar por link', () => {
    assert.equal(pageKind('/medios/PODCASTBTC').kind, 'privada');
    assert.equal(pageKind('/medios').kind, 'privada');
    assert.equal(pageKind('/medios/ab').kind, 'no_existe');
    assert.ok(!(PUBLIC_PAGES as readonly string[]).includes('/medios'));
  });
});
