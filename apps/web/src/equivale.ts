import type { Articulo, Equivale } from '@regalale/core';
import type { UiLang } from './i18n/index.ts';

// «Equivale a…» (handoff 2026-11-29): quien regala puede contar en qué objeto pensó («unas
// zapatillas Adidas»). Es una referencia de valor, no un vale: nunca «hoy», «te alcanza» ni
// «comprate». El artículo viaja como género y número (core: Articulo) y cada idioma arma sus formas
// sin IA: indefinido para elegirlo, demostrativo con foto, «de» + definido para el agradecimiento.

interface Formas {
  /** Lo que elige quien regala: «un», «una», «unos», «unas». */
  readonly indefinido: string;
  /** Con foto: «este», «esta»… */
  readonly demostrativo: string;
  /** «de» + definido, para «la idea de las zapatillas»: «del», «de la»… */
  readonly deDefinido: string;
}

const FORMAS: Readonly<Record<UiLang, Readonly<Record<Articulo, Formas>>>> = {
  es: {
    ms: { indefinido: 'un', demostrativo: 'este', deDefinido: 'del' },
    fs: { indefinido: 'una', demostrativo: 'esta', deDefinido: 'de la' },
    mp: { indefinido: 'unos', demostrativo: 'estos', deDefinido: 'de los' },
    fp: { indefinido: 'unas', demostrativo: 'estas', deDefinido: 'de las' },
  },
  pt: {
    ms: { indefinido: 'um', demostrativo: 'este', deDefinido: 'do' },
    fs: { indefinido: 'uma', demostrativo: 'esta', deDefinido: 'da' },
    mp: { indefinido: 'uns', demostrativo: 'estes', deDefinido: 'dos' },
    fp: { indefinido: 'umas', demostrativo: 'estas', deDefinido: 'das' },
  },
  // En inglés no hay género: «a» y «some» (el masculino y el femenino se ven igual).
  en: {
    ms: { indefinido: 'a', demostrativo: 'this', deDefinido: 'of the' },
    fs: { indefinido: 'a', demostrativo: 'this', deDefinido: 'of the' },
    mp: { indefinido: 'some', demostrativo: 'these', deDefinido: 'of the' },
    fp: { indefinido: 'some', demostrativo: 'these', deDefinido: 'of the' },
  },
  it: {
    ms: { indefinido: 'un', demostrativo: 'questo', deDefinido: 'del' },
    fs: { indefinido: 'una', demostrativo: 'questa', deDefinido: 'della' },
    mp: { indefinido: 'dei', demostrativo: 'questi', deDefinido: 'dei' },
    fp: { indefinido: 'delle', demostrativo: 'queste', deDefinido: 'delle' },
  },
};

/** Los artículos que se ofrecen para elegir en cada idioma (en inglés, solo dos). */
export function articleChoices(lang: UiLang): readonly Articulo[] {
  return lang === 'en' ? ['ms', 'mp'] : ['ms', 'fs', 'mp', 'fp'];
}

export const articleLabel = (lang: UiLang, a: Articulo): string => FORMAS[lang][a].indefinido;

/** Con foto y sin descripción (decisión de la responsable, 29/11): «esto». */
const ESTO: Readonly<Record<UiLang, string>> = { es: 'esto', pt: 'isto', en: 'this', it: 'questo' };
export const thisThing = (lang: UiLang): string => ESTO[lang];

/** «unas zapatillas Adidas» (sin foto) o «estas zapatillas Adidas» (con foto). */
export function objectText(lang: UiLang, e: Equivale, withPhoto: boolean): string {
  const f = FORMAS[lang][e.articulo];
  return `${withPhoto ? f.demostrativo : f.indefinido} ${e.texto.trim()}`;
}

/** «de las zapatillas Adidas», para el mensaje de agradecimiento. */
export function ofTheObject(lang: UiLang, e: Equivale): string {
  return `${FORMAS[lang][e.articulo].deDefinido} ${e.texto.trim()}`;
}

/** El ejemplo de muestra antes de que escriba nada, en cada idioma. */
export const SAMPLE_ARTICLE: Readonly<Record<UiLang, Articulo>> = { es: 'fp', pt: 'mp', en: 'mp', it: 'fp' };
