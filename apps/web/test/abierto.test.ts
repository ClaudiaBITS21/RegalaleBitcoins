import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { openedByRecipient } from '../src/claim/abierto.ts';

describe('«¿Qué hago con mis bitcoin?» solo para quien abrió el regalo (30/11/2026)', () => {
  it('abierto por quien lo recibió: sí', () => {
    assert.equal(openedByRecipient({ estado: 'reclamado', reclamo: { txid: 'a', tipo: 'reclamo' } }), true);
    assert.equal(openedByRecipient({ estado: 'retirado', reclamo: { txid: 'a', tipo: 'reclamo' } }), true);
  });
  it('recuperado por quien lo regaló, o sin abrir: no', () => {
    assert.equal(openedByRecipient({ estado: 'recuperado', reclamo: { txid: 'a', tipo: 'recupero' } }), false);
    assert.equal(openedByRecipient({ estado: 'retirado', reclamo: { txid: 'a', tipo: 'recupero' } }), false);
    assert.equal(openedByRecipient({ estado: 'activo', reclamo: null }), false);
    assert.equal(openedByRecipient({ estado: 'esperando', reclamo: null }), false);
  });
});
