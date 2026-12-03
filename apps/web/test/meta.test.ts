import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { translate, type UiLang } from '../src/i18n/index.ts';
import { headFor, socialFor } from '../src/meta.ts';

// Vista previa y datos estructurados por página (pendientes del SEO, 3/12/2026).
const t = (lang: UiLang) => (k: Parameters<typeof translate>[1]) => translate(lang, k, undefined, 'vos');
const og = (s: NonNullable<ReturnType<typeof socialFor>>, p: string) => s.og.filter((o) => o.property === p).map((o) => o.content);

describe('vista previa y datos estructurados de cada página', () => {
  it('cada página pública, en su idioma y con su dirección', () => {
    const s = socialFor('/en/por-que', t('en'), true)!;
    const h = headFor('/en/por-que', t('en'), true);
    assert.deepEqual(og(s, 'og:title'), [h.title]);
    assert.deepEqual(og(s, 'og:description'), [h.description]);
    assert.deepEqual(og(s, 'og:url'), ['https://regalalebitcoin.com/en/por-que']);
    assert.deepEqual(og(s, 'og:locale'), ['en_US']);
    assert.deepEqual(og(s, 'og:locale:alternate'), ['es_AR', 'pt_BR', 'it_IT']);
    assert.deepEqual(og(s, 'og:image:alt'), [translate('en', 'seo.ogAlt')]);
    const graph = (s.jsonLd as { '@graph': Array<Record<string, unknown>> })['@graph'];
    assert.equal(graph[0]?.['@type'], 'WebPage');
    assert.equal(graph[0]?.['inLanguage'], 'en');
    assert.equal(graph[0]?.['url'], 'https://regalalebitcoin.com/en/por-que');
    const crumbs = graph[1] as { itemListElement: Array<{ item: string }> };
    assert.deepEqual(crumbs.itemListElement.map((c) => c.item), ['https://regalalebitcoin.com/en/', 'https://regalalebitcoin.com/en/por-que']);
  });
  it('la home no lleva migas; el castellano es es_AR', () => {
    const s = socialFor('/', t('es'), true)!;
    assert.deepEqual(og(s, 'og:locale'), ['es_AR']);
    assert.deepEqual(og(s, 'og:url'), ['https://regalalebitcoin.com/']);
    assert.equal((s.jsonLd as { '@graph': unknown[] })['@graph'].length, 1);
  });
  it('nada en la red de prueba ni en páginas privadas o que no existen', () => {
    assert.equal(socialFor('/por-que', t('es'), false), null);
    assert.equal(socialFor('/panel', t('es'), true), null);
    assert.equal(socialFor('/r/AAAAAAAAAAAAAAAAAAAAAA', t('es'), true), null);
    assert.equal(socialFor('/no-existe', t('es'), true), null);
  });
});
