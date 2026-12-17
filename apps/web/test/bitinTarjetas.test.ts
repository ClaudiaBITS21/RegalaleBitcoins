import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { OCCASION_LABELS } from '../src/content/occasions.ts';

const dir = new URL('../src/bitin/tarjetas-3d/', import.meta.url);
describe('Tarjetas de Bitín 3D', () => {
  it('hay una imagen WebP por cada ocasión, incluidas las claves anteriores', () => {
    assert.deepEqual(readdirSync(dir).filter(f => f.endsWith('.webp')).sort(), Object.keys(OCCASION_LABELS).map(k => `${k}.webp`).sort());
    for (const k of Object.keys(OCCASION_LABELS)) {
      const bytes = readFileSync(new URL(`${k}.webp`, dir));
      assert.equal(bytes.subarray(0, 4).toString('ascii'), 'RIFF', k);
      assert.equal(bytes.subarray(8, 12).toString('ascii'), 'WEBP', k);
    }
  });
});
