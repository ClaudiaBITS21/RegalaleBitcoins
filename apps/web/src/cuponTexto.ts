import type { CouponCredits, CouponView } from './api.ts';
import { occasionLabel } from './content/occasions.ts';
import type { Key, UiLang } from './i18n/index.ts';

// Textos de lo que da un cupón (cupones combinados, handoff 6/12/2026): regalos y listas a la vez,
// para una o varias ocasiones («para Navidad o Reyes»; con tres o más, «para Navidad, Reyes o
// cumpleaños»). Lo usan la página del cupón, el admin y «Mi plan».

type T = (key: Key, vars?: Readonly<Record<string, string | number>>) => string;

/** «a y b»; con tres o más, «a, b y c». */
export function joinAnd(t: T, parts: readonly string[]): string {
  if (parts.length < 2) return parts[0] ?? '';
  return t('invitacion.y', { a: parts.slice(0, -1).join(', '), b: parts[parts.length - 1] as string });
}

/** «Navidad o Reyes»; con tres o más, «Navidad, Reyes o cumpleaños». */
export function occasionsText(t: T, lang: UiLang, keys: readonly string[]): string {
  const names = keys.map((k) => occasionLabel(k, lang));
  if (names.length < 2) return names[0] ?? '';
  return t('invitacion.o', { a: names.slice(0, -1).join(', '), b: names[names.length - 1] as string });
}

/**
 * Los créditos de un cupón, en partes para unir con el descuento: «5 regalos gratis», «1 lista
 * gratis para Navidad o Reyes» (las ocasiones van con la última parte).
 */
export function creditsParts(t: T, lang: UiLang, da: CouponCredits | null): string[] {
  if (da === null) return [];
  const parts: string[] = [];
  if (da.regalos !== null) parts.push(da.regalos === 1 ? t('invitacion.unRegalo') : t('invitacion.nRegalos', { n: da.regalos }));
  if (da.listas !== null) parts.push(da.listas === 1 ? t('invitacion.unaLista') : t('invitacion.nListas', { n: da.listas }));
  const last = parts.length - 1;
  if (da.ocasiones.length > 0 && last >= 0) parts[last] = t('invitacion.ocasion', { que: parts[last] as string, ocasion: occasionsText(t, lang, da.ocasiones) });
  return parts;
}

/** Todo lo que da un cupón en una frase: «21 % de descuento en los planes, 5 regalos gratis y 1 lista gratis». */
export function couponText(t: T, lang: UiLang, c: Pick<CouponView, 'descuento' | 'da'>): string {
  const parts: string[] = [];
  if (c.descuento !== null) parts.push(c.descuento === 100 ? t('invitacion.gratis') : t('invitacion.descuento', { n: c.descuento }));
  parts.push(...creditsParts(t, lang, c.da));
  return joinAnd(t, parts);
}

/** Las ocasiones de un saldo de créditos («navidad,reyes»), dichas: «Navidad o Reyes». */
export const occasionKeyText = (t: T, lang: UiLang, key: string): string => occasionsText(t, lang, key.split(','));

/**
 * Lo que da un cupón tal como lo dice su imagen (la del admin y la de la vista previa del link), con
 * mayúscula inicial: la página de propuesta para un medio muestra lo mismo (Rodolfo, 14/12/2026).
 * En castellano nombra los planes («Gratis el pack Node y 1 lista gratis»); en los otros idiomas,
 * como la invitación. `planName`: el nombre de un plan en castellano.
 */
export function couponDescription(
  t: T,
  lang: UiLang,
  c: Pick<CouponView, 'descuento' | 'productos' | 'da'>,
  planName: (id: string) => string,
): string {
  const parts: string[] = [];
  if (c.descuento !== null) {
    if (lang === 'es') {
      const names = c.productos.map(planName);
      const packs = names.length === 0 ? 'los packs' : names.length === 1 ? `el pack ${names[0]}` : `los packs ${joinAnd(t, names)}`;
      parts.push(c.descuento === 100 ? `gratis ${packs}` : `${c.descuento} % de descuento en ${packs}`);
    } else {
      parts.push(c.descuento === 100 ? t('invitacion.gratis') : t('invitacion.descuento', { n: c.descuento }));
    }
  }
  parts.push(...creditsParts(t, lang, c.da));
  const que = joinAnd(t, parts);
  return que.charAt(0).toUpperCase() + que.slice(1);
}
