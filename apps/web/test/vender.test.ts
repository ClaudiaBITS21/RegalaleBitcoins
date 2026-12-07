import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sellBlock, sellNoteKeys } from '../src/exchange.ts';
import { translate } from '../src/i18n/index.ts';

// El exchange en «Vendelos» (handoff 1/12/2026, punto 4).
const plus = { paises: ['GT', 'HN'], plus: true };
const sinPlus = { paises: ['GT', 'HN'], plus: false };

describe('«Vendelos»: cuándo va el bloque del exchange (1/12/2026)', () => {
  it('regalo con exchange: según lo que eligió quien regaló, con plus y en su país', () => {
    assert.equal(sellBlock({ ex: 'coincaex', recomienda: true }, plus, null, 'GT'), 'si');
    assert.equal(sellBlock({ ex: 'coincaex', recomienda: false }, plus, null, 'HN'), 'no');
  });
  it('sin plus, fuera de sus países, inactivo o sin respuesta: nada', () => {
    assert.equal(sellBlock({ ex: 'coincaex', recomienda: true }, sinPlus, null, 'GT'), null);
    assert.equal(sellBlock({ ex: 'coincaex', recomienda: true }, plus, null, 'AR'), null);
    assert.equal(sellBlock({ ex: 'coincaex', recomienda: true }, plus, null, null), null);
    assert.equal(sellBlock({ ex: 'coincaex', recomienda: true }, null, null, 'GT'), null);
    assert.equal(sellBlock({ ex: 'coincaex' }, plus, null, 'GT'), null);
  });
  it('regalo sin exchange: el que invitó a esta visita, «Te invita…», con plus y en su país', () => {
    assert.equal(sellBlock({}, null, plus, 'GT'), 'invita');
    assert.equal(sellBlock({}, null, sinPlus, 'GT'), null);
    assert.equal(sellBlock({}, null, plus, 'AR'), null);
    // El del regalo manda sobre el de la visita.
    assert.equal(sellBlock({ ex: 'otro', recomienda: true }, sinPlus, plus, 'GT'), null);
  });
});

describe('«Vendelos»: el aviso de espacio pago (7/12/2026)', () => {
  it('los cuatro casos llevan «apoya a Regalale Bitcoin»; con «Sí», antes, de quién es la recomendación', () => {
    assert.deepEqual(sellNoteKeys('si', true), ['ex.vender.nota', 'ex.vender.apoya']);
    assert.deepEqual(sellNoteKeys('si', false), ['ex.vender.notaAnonimo', 'ex.vender.apoya']);
    assert.deepEqual(sellNoteKeys('no', true), ['ex.vender.apoya']);
    assert.deepEqual(sellNoteKeys('invita', false), ['ex.vender.apoya']);
  });
  it('el texto dice «apoya» y nunca «patrocinado»', () => {
    for (const lang of ['es', 'pt', 'en', 'it'] as const) {
      for (const trato of ['vos', 'tu'] as const) {
        const s = translate(lang, 'ex.vender.apoya', { exchange: 'X' }, trato);
        assert.ok(!/patrocin|sponsor|sponsoriz/i.test(s), s);
      }
    }
    assert.equal(translate('es', 'ex.vender.apoya', { exchange: 'Coincaex' }, 'vos'), 'Coincaex apoya a Regalale Bitcoin.');
    assert.equal(translate('es', 'ex.vender.apoya', { exchange: 'Coincaex' }, 'tu'), 'Coincaex apoya a Regálale Bitcoin.');
  });
});
