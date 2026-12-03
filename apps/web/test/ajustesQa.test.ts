import { deriveGift, generateMasterMnemonic, getNetwork, masterRootFromMnemonic } from '@regalale/core';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Products } from '../src/api.ts';
import { welcomeOf, welcomeText } from '../src/bienvenida.ts';
import { targetSize } from '../src/give/ownImage.ts';
import { format, type Key } from '../src/i18n/index.ts';
import { es } from '../src/i18n/es.ts';
import { faltaLista } from '../src/lists/falta.ts';
import { canResumePayment, paymentOf } from '../src/panel/retomarPago.ts';

// Ajustes de QA de la primera vuelta en iPhone (handoff 3/12/2026).

describe('aj-002: la lista nueva dice qué falta', () => {
  const limits = { title: 60, message: 280 };
  const full = { forWhom: 'Ana y Leo', title: 'Casamiento', occasion: true, message: '', pesos: false, dato: '', titular: '', cobro: { ok: true } as const, convert: false };
  it('completa: nada', () => assert.equal(faltaLista(full, limits), null));
  it('lo primero que falta, en orden', () => {
    assert.equal(faltaLista({ ...full, forWhom: '  ', title: '' }, limits), 'lista.falta.para');
    assert.equal(faltaLista({ ...full, title: ' ' }, limits), 'lista.falta.titulo');
    assert.equal(faltaLista({ ...full, occasion: false }, limits), 'lista.falta.ocasion');
    assert.equal(faltaLista({ ...full, title: 'x'.repeat(61) }, limits), 'lista.falta.tituloLargo');
    assert.equal(faltaLista({ ...full, message: 'x'.repeat(281) }, limits), 'lista.falta.mensajeLargo');
  });
  it('con transferencias: dato, titular y compromiso', () => {
    const p = { ...full, pesos: true };
    assert.equal(faltaLista({ ...p, cobro: { ok: false, error: null } }, limits), 'lista.falta.dato');
    assert.equal(faltaLista({ ...p, dato: 'ana.leo.mp', cobro: { ok: false, error: null } }, limits), 'lista.falta.titular');
    assert.equal(faltaLista({ ...p, dato: 'a', cobro: { ok: false, error: 'lista.cobro.error.formato' } }, limits), 'lista.falta.datoInvalido');
    assert.equal(faltaLista({ ...p, dato: 'ana.leo.mp', titular: 'Ana', cobro: { ok: true } }, limits), 'lista.falta.compromiso');
    assert.equal(faltaLista({ ...p, dato: 'ana.leo.mp', titular: 'Ana', cobro: { ok: true }, convert: true }, limits), null);
  });
});

describe('aj-004: lo gratis sale del admin', () => {
  const t = (k: Key, v?: Readonly<Record<string, string | number>>) => format(es[k], v);
  const products = (regalos: number, listasCumple: number, listasOtras: number): Products => ({
    cobroActivo: true,
    seVende: true,
    fundadoresQuedan: 0,
    productos: [{ codigo: 'bienvenida', precioSats: '0', regalos, listasCumple, listasOtras, plan: null, regalosLibres: false, dias: null, cupo: null, seVendeSuelto: false }],
  });
  it('lee regalos y listas de la fila «bienvenida»', () => {
    assert.deepEqual(welcomeOf(products(3, 0, 1)), { regalos: 3, listas: 1 });
    assert.equal(welcomeOf(null), null);
  });
  it('con su plural, y sin listas cuando son 0', () => {
    assert.equal(welcomeText({ regalos: 3, listas: 1 }, t, 'es'), '3 regalos y 1 lista');
    assert.equal(welcomeText({ regalos: 5, listas: 0 }, t, 'es'), '5 regalos');
    assert.equal(welcomeText({ regalos: 1, listas: 2 }, t, 'es'), '1 regalo y 2 listas');
  });
  it('ningún texto trae el número de regalos gratis escrito a mano', () => {
    for (const k of ['precios.bajada', 'plan.bienvenida', 'regalar.creditos.bienvenida'] as const) assert.doesNotMatch(es[k], /\b5\b/);
  });
});

describe('aj-013: la foto del «equivale a» va entera', () => {
  it('conserva la proporción y no la agranda', () => {
    assert.deepEqual(targetSize(4000, 3000, true), { w: 1280, h: 960 });
    assert.deepEqual(targetSize(3000, 4000, true), { w: 960, h: 1280 });
    assert.deepEqual(targetSize(800, 600, true), { w: 800, h: 600 });
  });
  it('la imagen de la tarjeta sigue recortada', () => assert.deepEqual(targetSize(4000, 3000, false), { w: 1024, h: 800 }));
});

describe('aj-011: terminar de pagar con la dirección del regalo ya creado', () => {
  const network = getNetwork('signet');
  const master = generateMasterMnemonic();
  const address = deriveGift(masterRootFromMnemonic(master), 3, 'es', network).address;
  const g = { estado: 'esperando', sats: '0', indice: 3, idioma: 'es' as const, rutaRecupero: null, direccion: address, satsEsperados: '21000' };
  it('misma dirección y el monto esperado', () => {
    assert.equal(canResumePayment(g), true);
    assert.deepEqual(paymentOf(master, g, network), { address, sats: 21_000n });
  });
  it('si la dirección no coincide, nada', () => {
    assert.equal(paymentOf(generateMasterMnemonic(), g, network), null);
    assert.equal(paymentOf(master, { ...g, indice: 4 }, network), null);
  });
  it('solo sin ningún pago y sin recupero avanzado', () => {
    assert.equal(canResumePayment({ ...g, sats: '1000' }), false);
    assert.equal(canResumePayment({ ...g, estado: 'activo' }), false);
    assert.equal(canResumePayment({ ...g, rutaRecupero: 'abcd1234/84h/1h/0h/0/0/0' }), false);
    assert.equal(canResumePayment({ ...g, satsEsperados: null }), false);
  });
});
