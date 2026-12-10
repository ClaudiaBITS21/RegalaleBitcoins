import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { svgCompacto, svgLogo } from '../src/content/logo.ts';
import { TRAZOS } from '../src/content/marca-trazos.ts';
import { DICTS, translate, UI_LANGS } from '../src/i18n/index.ts';
import { tu } from '../src/i18n/tu.ts';
import { DOMINIO, DOMINIO_GIFTEM, entradaGiftem, MARCAS, marcaDe, NOMBRE_EN_TEXTO } from '../src/marca.ts';
import { MANIFIESTO } from '../src/meta.ts';

// La marca según el idioma (pedido de Rodolfo, 10/12/2026): «Regalale Bitcoin» en castellano e
// italiano, «Gift’em Bitcoin» en inglés y «Gift em Bitcoin» en portugués.

const PUBLIC = new URL('../public/', import.meta.url);

describe('La marca según el idioma', () => {
  it('cada idioma tiene su nombre, y es el mismo en los textos (clave «marca»)', () => {
    assert.equal(marcaDe('es').nombre, 'Regalale Bitcoin');
    assert.equal(marcaDe('es', 'tu').nombre, 'Regálale Bitcoin');
    assert.equal(marcaDe('it').nombre, 'Regalale Bitcoin');
    assert.equal(marcaDe('en').nombre, 'Gift’em Bitcoin');
    assert.equal(marcaDe('pt').nombre, 'Gift em Bitcoin');
    for (const lang of UI_LANGS) assert.equal(translate(lang, 'marca'), marcaDe(lang).nombre, lang);
    assert.equal(translate('es', 'marca', undefined, 'tu'), marcaDe('es', 'tu').nombre);
    // El trato solo cambia el nombre en castellano.
    assert.equal(marcaDe('en', 'tu').nombre, 'Gift’em Bitcoin');
  });

  it('el dominio que se muestra: giftembitcoin.com en inglés y portugués; el de siempre en el resto', () => {
    assert.equal(marcaDe('en').dominio, DOMINIO_GIFTEM);
    assert.equal(marcaDe('pt').dominio, DOMINIO_GIFTEM);
    assert.equal(marcaDe('es').dominio, DOMINIO);
    assert.equal(marcaDe('it').dominio, DOMINIO);
  });

  it('ningún texto nombra la marca de otro idioma', () => {
    const otras = (lang: (typeof UI_LANGS)[number]) => MARCAS.filter((m) => m.id !== marcaDe(lang).id).map((m) => m.nombre);
    for (const lang of UI_LANGS) {
      for (const [key, value] of Object.entries(DICTS[lang])) {
        for (const otra of otras(lang)) assert.ok(!value.includes(otra), `${lang}.${key} dice «${otra}»`);
        // Tampoco la forma vieja, todo junto. El dominio y el mail (en minúscula) sí pueden estar.
        assert.ok(!/RegalaleBitcoin/.test(value) || lang === 'es' || lang === 'it', `${lang}.${key}`);
        if (lang === 'en' || lang === 'pt') assert.ok(!/Reg[aá]lale/.test(value), `${lang}.${key} dice Regalale`);
        // En inglés, siempre con el apóstrofo tipográfico.
        assert.ok(!/Gift'em/.test(value), `${lang}.${key} lleva el apóstrofo recto`);
      }
    }
    for (const [key, value] of Object.entries(tu)) assert.ok(!/Gift/.test(value ?? '') || /gift ?card/i.test(value ?? ''), `tu.${key}`);
  });

  it('el nombre se reconoce dentro de un texto en todas sus formas (para pintarlo de naranja)', () => {
    for (const nombre of ['Regalale Bitcoin', 'Regálale Bitcoin', 'Gift’em Bitcoin', 'Gift em Bitcoin']) {
      assert.deepEqual(`Con ${nombre} se arma en dos minutos.`.split(NOMBRE_EN_TEXTO), ['Con ', nombre, ' se arma en dos minutos.']);
    }
    assert.deepEqual('gift’em bitcoin in a couple of taps'.split(NOMBRE_EN_TEXTO), ['gift’em bitcoin in a couple of taps']);
  });

  it('cada marca tiene su logotipo, horizontal y compacto, con la misma geometría', () => {
    for (const m of MARCAS) {
      const t = TRAZOS[m.id];
      assert.ok(t.p1.startsWith('M') && t.p2.startsWith('M') && t.b1.startsWith('M') && t.b2.startsWith('M'), m.id);
      assert.equal(t.cap, 66);
      assert.equal(t.h, 157);
      // BITCOIN mide lo mismo en todas (el trazo de las nuevas difiere en décimas de redondeo).
      assert.equal(t.wb, TRAZOS.regalale.wb);
      // El ancho del horizontal: la caja, las dos partes y el margen.
      const sep = m.logo.a.length > 1 ? 20 : 0;
      assert.ok(Math.abs(t.w - (180 + t.wa + sep + t.wb + 4)) < 0.11, m.id);
      for (const v of ['claro', 'naranja', 'oscuro'] as const) {
        assert.ok(svgLogo(v, m.id).includes(t.p1));
        assert.ok(svgCompacto(v, false, m.id).includes(t.b1));
      }
    }
    // Sin marca, el de siempre.
    assert.equal(svgLogo('claro'), svgLogo('claro', 'regalale'));
    assert.equal(svgCompacto('claro'), svgCompacto('claro', false, 'regalale'));
    assert.equal(TRAZOS.giftem.b2, TRAZOS['giftem-pt'].b2);
    assert.notEqual(svgLogo('claro', 'giftem'), svgLogo('claro', 'giftem-pt'));
  });

  it('cada marca tiene su manifiesto y sus imágenes con el nombre escrito', () => {
    const og = readdirSync(PUBLIC).filter((f) => /^og(-(navidad|reyes))?\.jpg$/.test(f));
    assert.deepEqual(og.sort(), ['og-navidad.jpg', 'og-reyes.jpg', 'og.jpg']);
    for (const m of MARCAS) {
      const manifest = JSON.parse(readFileSync(new URL(`.${MANIFIESTO[m.sufijo]}`, PUBLIC), 'utf8')) as { name: string; short_name: string; start_url: string; id: string };
      assert.equal(manifest.name, m.nombre);
      assert.equal(manifest.short_name, m.nombre);
      assert.equal(manifest.start_url, m.sufijo === '' ? '/' : `/${m.sufijo.slice(1)}/`);
      assert.equal(manifest.id, manifest.start_url);
      for (const f of og) assert.ok(existsSync(new URL(f.replace('.jpg', `${m.sufijo}.jpg`), PUBLIC)), `${f} de ${m.nombre}`);
      assert.ok(existsSync(new URL(`mail/logo-naranja${m.sufijo}.png`, PUBLIC)), `logo del mail de ${m.nombre}`);
    }
  });
});

describe('imágenes para compartir ya hechas', () => {
  it('las de regalos en inglés y portugués se rehacen si son de antes del logotipo nuevo; las demás, no', async () => {
    const { DISENO_VISTA, DISENO_VISTA_GIFTEM, vistaVieja } = await import('../src/give/disenoVista.ts');
    const needsNewPreview = (g: { idioma: string; vistaCreada: string | null | undefined }) => vistaVieja(g.idioma, g.vistaCreada);
    const g = (idioma: string, vistaCreada: string | null | undefined) => ({ idioma, vistaCreada });
    const entre = new Date((Date.parse(DISENO_VISTA) + Date.parse(DISENO_VISTA_GIFTEM)) / 2).toISOString();
    assert.ok(Date.parse(DISENO_VISTA) < Date.parse(DISENO_VISTA_GIFTEM));
    assert.deepEqual(['es', 'it', 'en', 'pt'].map((l) => needsNewPreview(g(l, entre))), [false, false, true, true]);
    const despues = new Date(Date.parse(DISENO_VISTA_GIFTEM) + 1000).toISOString();
    assert.deepEqual(['es', 'it', 'en', 'pt'].map((l) => needsNewPreview(g(l, despues))), [false, false, false, false]);
    assert.equal(needsNewPreview(g('en', null)), true);
    assert.equal(needsNewPreview(g('en', undefined)), false);
  });
});

describe('giftembitcoin.com: la puerta de entrada', () => {
  const loc = (hostname: string, pathname: string, search = '', hash = '') => ({ hostname, pathname, search, hash });

  it('solo actúa en giftembitcoin.com (con o sin www)', () => {
    assert.equal(entradaGiftem(loc('regalalebitcoin.com', '/'), ['en-US']), null);
    assert.equal(entradaGiftem(loc('regalalebitcoins.web.app', '/'), ['en-US']), null);
    assert.equal(entradaGiftem(loc('localhost', '/'), ['en-US']), null);
    assert.equal(entradaGiftem(loc('giftembitcoin.com', '/'), ['en-US']), 'https://regalalebitcoin.com/en/');
    assert.equal(entradaGiftem(loc('www.GiftEmBitcoin.com', '/'), ['en-US']), 'https://regalalebitcoin.com/en/');
  });

  it('en inglés, o en portugués si el navegador está en portugués', () => {
    assert.equal(entradaGiftem(loc('giftembitcoin.com', '/'), ['pt-BR', 'en']), 'https://regalalebitcoin.com/pt/');
    assert.equal(entradaGiftem(loc('giftembitcoin.com', '/'), ['en-GB', 'pt']), 'https://regalalebitcoin.com/en/');
    assert.equal(entradaGiftem(loc('giftembitcoin.com', '/'), ['de-DE', 'pt-PT']), 'https://regalalebitcoin.com/pt/');
    assert.equal(entradaGiftem(loc('giftembitcoin.com', '/'), ['es-AR']), 'https://regalalebitcoin.com/en/');
    assert.equal(entradaGiftem(loc('giftembitcoin.com', '/'), []), 'https://regalalebitcoin.com/en/');
  });

  it('una página pública va a su versión en ese idioma; con prefijo, queda como vino', () => {
    assert.equal(entradaGiftem(loc('giftembitcoin.com', '/por-que'), ['en']), 'https://regalalebitcoin.com/en/por-que');
    assert.equal(entradaGiftem(loc('giftembitcoin.com', '/precios', '?x=1'), ['pt-BR']), 'https://regalalebitcoin.com/pt/precios?x=1');
    assert.equal(entradaGiftem(loc('giftembitcoin.com', '/it/precios'), ['en']), 'https://regalalebitcoin.com/it/precios');
    assert.equal(entradaGiftem(loc('giftembitcoin.com', '/pt/'), ['en']), 'https://regalalebitcoin.com/pt/');
  });

  it('un regalo conserva el link entero, con la clave después del #, y no fuerza el idioma', () => {
    const id = 'A'.repeat(22);
    assert.equal(entradaGiftem(loc('giftembitcoin.com', `/r/${id}`, '', '#clave-del-regalo'), ['en']), `https://regalalebitcoin.com/r/${id}#clave-del-regalo`);
    assert.equal(entradaGiftem(loc('giftembitcoin.com', `/l/${id}`, '', '#clave'), ['pt-BR']), `https://regalalebitcoin.com/l/${id}#clave`);
  });

  it('cupones, links de exchanges y panel llevan el idioma, salvo que ya traigan uno', () => {
    assert.equal(entradaGiftem(loc('giftembitcoin.com', '/c/K7M2P'), ['en']), 'https://regalalebitcoin.com/c/K7M2P?l=en');
    assert.equal(entradaGiftem(loc('giftembitcoin.com', '/c/K7M2P', '?l=it'), ['en']), 'https://regalalebitcoin.com/c/K7M2P?l=it');
    assert.equal(entradaGiftem(loc('giftembitcoin.com', '/de/coincaex'), ['pt-BR']), 'https://regalalebitcoin.com/de/coincaex?l=pt');
    assert.equal(entradaGiftem(loc('giftembitcoin.com', '/panel', '', '#acceso=x'), ['en']), 'https://regalalebitcoin.com/panel?l=en#acceso=x');
    // Lo que no existe llega igual, para que la web muestre su «no encontramos esta página».
    assert.equal(entradaGiftem(loc('giftembitcoin.com', '/cualquier-cosa'), ['en']), 'https://regalalebitcoin.com/cualquier-cosa');
  });
});
