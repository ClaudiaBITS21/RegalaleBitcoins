import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, hkdfSync } from 'node:crypto';
import { describe, it } from 'node:test';
import { base64urlnopad } from '@scure/base';
import { isSealedCard, openCard, sealCard } from '../src/index.ts';

// Tarjeta cifrada con la semilla del regalo (docs/derivacion.md, «Tarjeta»). El vector fija el
// esquema: si cambia, las tarjetas ya guardadas dejan de abrirse.
const SEED = Uint8Array.from({ length: 16 }, (_, i) => i);
const IV = Uint8Array.from({ length: 12 }, (_, i) => 0xa0 + i);
const ADDRESS = 'tb1qy9nq3wd36d6gd06y7sx8s07dz2fc3wuaf3jehy';
const CARD = { para: 'Andrés', de: 'Claudia', mensaje: '¡Feliz cumple! 🎂' };
const VECTOR = 't1.oKGio6Slpqeoqaqr.iWacsFYXExCSq60-z3zQZ34v5wR_l3nKrBzbcv7g2BLOuN44eYPjCbmOZ3DELGtwpztOzUWKeTyjRsx1VaZcULNg4__HyCXbkHNGEY4AcXgwFQ';

describe('Tarjeta cifrada con el link', () => {
  it('vector fijo, y el mismo resultado calculado aparte con node:crypto', async () => {
    assert.equal(await sealCard(SEED, ADDRESS, CARD, IV), VECTOR);
    const key = Buffer.from(hkdfSync('sha256', SEED, new Uint8Array(0), 'regalalebitcoins/tarjeta/v1/aes-gcm', 32));
    const c = createCipheriv('aes-256-gcm', key, IV);
    c.setAAD(Buffer.from(`regalalebitcoins/tarjeta/v1${ADDRESS}`));
    const body = Buffer.concat([c.update(JSON.stringify(CARD), 'utf8'), c.final(), c.getAuthTag()]);
    assert.equal(`t1.${base64urlnopad.encode(IV)}.${base64urlnopad.encode(body)}`, VECTOR);
  });

  it('abre con la misma semilla y dirección; no con otra semilla, otra dirección ni alterada', async () => {
    assert.deepEqual(await openCard(SEED, ADDRESS, VECTOR), CARD);
    const other = SEED.slice();
    other[0] = 99;
    await assert.rejects(openCard(other, ADDRESS, VECTOR), /INVALID_CARD|no se puede abrir/);
    await assert.rejects(openCard(SEED, 'tb1qotra', VECTOR));
    await assert.rejects(openCard(SEED, ADDRESS, `${VECTOR.slice(0, -2)}AA`));
    await assert.rejects(openCard(SEED, ADDRESS, 'v1.x.y'));
  });

  it('al azar, cada sellado es distinto y no contiene el texto; «de» puede faltar', async () => {
    // Nombre largo: el cifrado es base64url al azar y un nombre corto («Ana») aparece en él por
    // casualidad cada tanto (pasó en CI el 18/11/2026); uno de 12 letras, en la práctica nunca.
    const para = 'Anastasiadis';
    const a = await sealCard(SEED, ADDRESS, { para, de: null, mensaje: '' });
    const b = await sealCard(SEED, ADDRESS, { para, de: null, mensaje: '' });
    assert.ok(a !== b && isSealedCard(a) && !a.includes(para));
    assert.deepEqual(await openCard(SEED, ADDRESS, a), { para, de: null, mensaje: '' });
    assert.equal(isSealedCard('Ana'), false);
  });

  it('«equivale a…» (29/11/2026): va dentro de lo cifrado; sin ella, el contenido es el de siempre', async () => {
    const card = { ...CARD, equivale: { articulo: 'fp', texto: 'zapatillas Adidas' } } as const;
    const sealed = await sealCard(SEED, ADDRESS, card, IV);
    assert.notEqual(sealed, VECTOR);
    assert.ok(!sealed.includes('Adidas'));
    assert.deepEqual(await openCard(SEED, ADDRESS, sealed), card);
    // Con equivale null, lo mismo que una tarjeta sin equivale (el vector de antes).
    assert.equal(await sealCard(SEED, ADDRESS, { ...CARD, equivale: null }, IV), VECTOR);
    // El contenido lleva el artículo como género y número, y el texto tal cual.
    const key = Buffer.from(hkdfSync('sha256', SEED, new Uint8Array(0), 'regalalebitcoins/tarjeta/v1/aes-gcm', 32));
    const parts = sealed.split('.');
    const body = base64urlnopad.decode(parts[2] as string);
    const d = createDecipheriv('aes-256-gcm', key, base64urlnopad.decode(parts[1] as string));
    d.setAAD(Buffer.from(`regalalebitcoins/tarjeta/v1${ADDRESS}`));
    d.setAuthTag(body.slice(-16));
    const plain = Buffer.concat([d.update(body.slice(0, -16)), d.final()]).toString('utf8');
    assert.equal(plain, JSON.stringify({ para: CARD.para, de: CARD.de, mensaje: CARD.mensaje, equivale: { articulo: 'fp', texto: 'zapatillas Adidas' } }));
    // Artículo desconocido, texto vacío o de más de 40 caracteres: no se sella.
    await assert.rejects(sealCard(SEED, ADDRESS, { ...CARD, equivale: { articulo: 'xx' as 'ms', texto: 'algo' } }));
    await assert.rejects(sealCard(SEED, ADDRESS, { ...CARD, equivale: { articulo: 'ms', texto: '  ' } }));
    await assert.rejects(sealCard(SEED, ADDRESS, { ...CARD, equivale: { articulo: 'ms', texto: 'x'.repeat(41) } }));
  });

  it('exchange por cuyo link llegó quien regala (29/11/2026): cifrado, opcional y con slug válido', async () => {
    const card = { ...CARD, ex: 'coincaex' };
    const sealed = await sealCard(SEED, ADDRESS, card, IV);
    assert.ok(!sealed.includes('coincaex'));
    assert.deepEqual(await openCard(SEED, ADDRESS, sealed), card);
    assert.equal(await sealCard(SEED, ADDRESS, { ...CARD, ex: null }, IV), VECTOR);
    await assert.rejects(sealCard(SEED, ADDRESS, { ...CARD, ex: 'Coin Caex' }));
  });

  it('si quien regala recomienda el exchange (1/12/2026): solo junto a ex, y el vector no cambia', async () => {
    for (const recomienda of [true, false]) {
      const card = { ...CARD, ex: 'coincaex', recomienda };
      assert.deepEqual(await openCard(SEED, ADDRESS, await sealCard(SEED, ADDRESS, card, IV)), card);
    }
    assert.deepEqual(await openCard(SEED, ADDRESS, await sealCard(SEED, ADDRESS, { ...CARD, ex: 'coincaex', recomienda: null }, IV)), { ...CARD, ex: 'coincaex' });
    assert.equal(await sealCard(SEED, ADDRESS, { ...CARD, recomienda: null }, IV), VECTOR);
    await assert.rejects(sealCard(SEED, ADDRESS, { ...CARD, recomienda: true }));
  });
});
