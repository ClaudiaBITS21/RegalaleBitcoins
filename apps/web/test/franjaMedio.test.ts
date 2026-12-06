import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FRANJA_DIAS, mediaCouponCode } from '../src/franjaMedio.ts';

// Franja «Te invita…» de un medio (6/12/2026): 7 días y solo mientras el código siga pendiente.
describe('franja de un medio', () => {
  const now = Date.UTC(2026, 11, 6);
  const saved = (vence: number) => JSON.stringify({ codigo: 'PODCASTBTC', vence });
  it('vigente y con el código pendiente: se muestra', () => {
    assert.equal(mediaCouponCode(saved(now + FRANJA_DIAS * 86_400_000), 'PODCASTBTC', now), 'PODCASTBTC');
  });
  it('vencida, ya usada (sin pendiente) u otro código pendiente: no', () => {
    assert.equal(mediaCouponCode(saved(now - 1), 'PODCASTBTC', now), null);
    assert.equal(mediaCouponCode(saved(now + 1000), null, now), null);
    assert.equal(mediaCouponCode(saved(now + 1000), 'OTRO', now), null);
    assert.equal(mediaCouponCode(null, 'PODCASTBTC', now), null);
    assert.equal(mediaCouponCode('roto', 'PODCASTBTC', now), null);
  });
});
