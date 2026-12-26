import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DICTS, type Key, translate, UI_LANGS } from '../src/i18n/index.ts';
import { pluralizarEditado, sonVarios, VARIOS } from '../src/i18n/varios.ts';
import { VOSEO } from './voseo.ts';

const marcadores = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();

describe('Dos o más nombres: la frase va en plural (26/12/2026)', () => {
  it('reconoce varios nombres en los 4 idiomas', () => {
    for (const n of ['Ofi y Milu', 'Ana e Inés', 'Ofi, Milu', 'Ofi,Milu y Rodo', 'Ofi & Milu', 'Ofi&Milu', 'Ofi + Milu', 'Emily and Jack', 'João e Maria', 'Sofia e Marco', 'OFI Y MILU', 'JOÃO E MARIA']) assert.equal(sonVarios(n), true, n);
  });
  it('un solo nombre sigue en singular', () => {
    for (const n of ['', null, undefined, 'Rodo', 'Yamila', 'Andy', 'Juan E Pérez', 'Juan E. Pérez', 'María de los Ángeles', 'Rodo,', '& Rodo', 'Rodo y', 'Eyra Candela']) assert.equal(sonVarios(n), false, String(n));
  });
  it('el caso de la captura', () => {
    assert.equal(translate('es', 'reclamo.de', { de: 'Ofi y Milu' }), 'Ofi y Milu te hicieron un regalo');
    assert.equal(translate('es', 'reclamo.de', { de: 'Rodo' }), 'Rodo te hizo un regalo');
    assert.equal(translate('es', 'equivale.frase', { de: 'Ofi y Milu', objeto: 'esta coctelera' }), 'Ofi y Milu pensaron en regalarte esta coctelera… pero prefirieron regalarte su valor en bitcoin.');
    assert.equal(translate('pt', 'reclamo.de', { de: 'João e Maria' }), 'João e Maria te deram um presente');
    assert.equal(translate('it', 'reclamo.de', { de: 'Sofia e Marco' }), 'Sofia e Marco ti hanno fatto un regalo');
    assert.equal(translate('en', 'ex.vender.si', { de: 'Ofi & Milu', exchange: 'X' }), 'Ofi & Milu recommend X,');
  });
  it('el mensaje para mandar combina quien regala y quien recibe', () => {
    const m = (de: string, para: string) => translate('es', 'regalar.mandar.mensajeLink', { de, para, motivo: '', link: 'L' }).split('.')[0];
    assert.equal(m('Rodo', 'Dani'), 'Dani, te hice un regalo');
    assert.equal(m('Ofi y Milu', 'Dani'), 'Dani, te hicimos un regalo');
    assert.equal(m('Rodo', 'Sofi y Martín'), 'Sofi y Martín, les hice un regalo');
    assert.equal(m('Ofi y Milu', 'Sofi y Martín'), 'Sofi y Martín, les hicimos un regalo');
  });
  it('cada versión en plural tiene los mismos marcadores, y con tú no queda voseo', () => {
    for (const lang of [...UI_LANGS, 'tu'] as const) {
      for (const [key, formas] of Object.entries(VARIOS[lang])) {
        for (const f of Object.values(formas)) assert.deepEqual(marcadores(f as string), marcadores(DICTS[lang === 'tu' ? 'es' : lang][key as Key]), `${lang}.${key}`);
      }
    }
    const nombres = { de: 'Ofi y Milu', para: 'Ana y Eva', nombre: 'Ana y Eva' };
    for (const key of Object.keys(VARIOS.es)) assert.doesNotMatch(translate('es', key as Key, nombres, 'tu'), VOSEO, key);
  });
  it('los textos de Bitín editados en el admin también pasan a plural', () => {
    assert.equal(pluralizarEditado('¡Mirá! {de} te hizo un regalo. Las palabras que te dio {de}: te las puede reenviar.'), '¡Mirá! {de} te hicieron un regalo. Las palabras que te dieron {de}: te las pueden reenviar.');
  });
});
