import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Coupon } from '../src/coupons.ts';
import { couponPreviewText, indexHtmlLoader } from '../src/share.ts';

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

// Cupones combinados (6/12/2026): hasta tres partes en la vista previa del link.
describe('qué da un cupón, en la vista previa', () => {
  const k = (o: Partial<Coupon>) => ({ descuento: null, da_regalos: null, da_listas: null, ...o }) as Coupon;
  it('con las tres cosas: coma y conjunción antes de la última', () => {
    assert.equal(couponPreviewText(k({ descuento: 21, da_regalos: 5, da_listas: 1 })), '21 % de descuento en los packs, 5 regalos gratis y 1 lista gratis para regalar bitcoin en regalalebitcoin.com.');
    assert.equal(couponPreviewText(k({ descuento: 21, da_regalos: 5, da_listas: 1 }), 'en'), '21% off plans, 5 free gifts and 1 free list to give bitcoin at regalalebitcoin.com.');
  });
  it('con dos o una', () => {
    assert.equal(couponPreviewText(k({ da_regalos: 2, da_listas: 1 }), 'pt'), '2 presentes grátis e 1 lista grátis para presentear bitcoin em regalalebitcoin.com.');
    assert.equal(couponPreviewText(k({ da_listas: 3 }), 'it'), '3 liste gratis per regalare bitcoin su regalalebitcoin.com.');
  });
});
