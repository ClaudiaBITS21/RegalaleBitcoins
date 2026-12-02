import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { pageKind, PUBLIC_PAGES } from '../src/rutas.ts';

// Lo que la web reconoce como página y lo que Firebase le manda (handoff SEO, 2/12/2026): una
// página que la web conoce no puede terminar en el 404 de Firebase, y viceversa.
const hosting = (JSON.parse(readFileSync(new URL('../../../firebase.json', import.meta.url), 'utf8')) as { hosting: Array<{ target: string; rewrites: Array<{ source?: string; regex?: string }> }> }).hosting;

function servedByWeb(target: string, path: string): boolean {
  if (path === '/' || path === '/cupones') return true;
  const site = hosting.find((h) => h.target === target)!;
  if (target === 'mainnet' && /^\/(r|c)\//.test(path)) return true; // la API sirve la web con su vista previa
  return site.rewrites.some((r) => (r.regex !== undefined && new RegExp(r.regex).test(path)) || r.source === path);
}

const SAMPLES = [
  ...PUBLIC_PAGES,
  '/por-que/',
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
  '/no-existe',
  '/regalar/otra-cosa',
  '/r/corto',
  '/wp-admin',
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
      for (const p of PUBLIC_PAGES.filter((x) => x !== '/')) assert.equal(rw.find((r) => r.source === p)?.destination, `${p}.html`, `${target} ${p}`);
    }
  });
  it('lo público es público, lo de una persona no se indexa', () => {
    assert.equal(pageKind('/por-que/').kind, 'publica');
    assert.equal(pageKind('/panel').kind, 'privada');
    assert.equal(pageKind('/r/AAAAAAAAAAAAAAAAAAAAAA').kind, 'privada');
    assert.equal(pageKind('/no-existe').kind, 'no_existe');
  });
});
