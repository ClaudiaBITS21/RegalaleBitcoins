import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { codigoDeNombre } from '../src/admin/medioCodigo.ts';

describe('código del cupón de un medio', () => {
  it('sale del nombre: mayúsculas, sin acentos, espacios ni signos, hasta 20', () => {
    assert.equal(codigoDeNombre('Bitcoin Podcast'), 'BITCOINPODCAST');
    assert.equal(codigoDeNombre('La Señal Económica 2027!'), 'LASENALECONOMICA2027');
    assert.equal(codigoDeNombre('Ñandú & Café — en vivo, con mucha más gente'), 'NANDUCAFEENVIVOCONMU');
    assert.equal(codigoDeNombre('¿?'), '');
  });
  it('lo que propone es un código válido de /medios/CODIGO', () => {
    // El mismo formato que mediaCode (medios.tsx): 4 a 20 letras y números.
    for (const n of ['Bitcoin Podcast', 'Crónicas Cripto', 'Radio 1234']) assert.match(codigoDeNombre(n), /^[A-Z0-9]{4,20}$/);
  });
});
