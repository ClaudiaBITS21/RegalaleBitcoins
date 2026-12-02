import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { indexHtmlLoader } from '../src/share.ts';

// La web vacía para los links de regalo (prerender, 2/12/2026): app.html; mientras la web nueva no
// esté publicada (la API va primero), index.html.
describe('la web vacía para la vista previa de los links', () => {
  const fake = (files: Record<string, string>) => (async (url: string | URL) => {
    const name = String(url).split('/').pop() ?? '';
    return files[name] === undefined ? new Response('no', { status: 404 }) : new Response(files[name]);
  }) as typeof fetch;

  it('usa app.html si existe', async () => {
    const load = indexHtmlLoader({ webDist: null, publicUrl: 'https://x.test', fetchImpl: fake({ 'app.html': 'vacía', 'index.html': 'home' }) });
    assert.equal(await load(), 'vacía');
  });
  it('sin app.html todavía, index.html', async () => {
    const load = indexHtmlLoader({ webDist: null, publicUrl: 'https://x.test', fetchImpl: fake({ 'index.html': 'home' }) });
    assert.equal(await load(), 'home');
  });
  it('otro error no cae en la home', async () => {
    const load = indexHtmlLoader({ webDist: null, publicUrl: 'https://x.test', fetchImpl: (async () => new Response('x', { status: 500 })) as typeof fetch });
    await assert.rejects(load());
  });
});
