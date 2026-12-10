import type { Trato, UiLang } from './i18n/index.ts';
import { localizedPath, pageKind } from './rutas.ts';

// La marca según el idioma (pedido de Rodolfo, 10/12/2026): en castellano e italiano sigue siendo
// «Regalale Bitcoin» (con tú, «Regálale Bitcoin»); en inglés es «Gift’em Bitcoin» y en portugués
// «Gift em Bitcoin», las dos con el dominio giftembitcoin.com. Es la misma web y la misma cuenta:
// cambian el nombre, el logotipo y la dirección que se muestra.

export type MarcaId = 'regalale' | 'giftem' | 'giftem-pt';

export interface Marca {
  readonly id: MarcaId;
  /** El nombre en un texto: título de la pestaña, mails, lectores de pantalla. */
  readonly nombre: string;
  /** El logotipo en mayúsculas: lo que va en peso 600 (cada parte, un bloque) y lo que va en 800. */
  readonly logo: { readonly a: readonly string[]; readonly b: string };
  /** La dirección que se muestra y se imprime (tarjetas, cupones, vista previa). */
  readonly dominio: string;
  /** Sufijo de las imágenes con texto (og-en.jpg, mail/logo-naranja-en.png); vacío en la de siempre. */
  readonly sufijo: '' | '-en' | '-pt';
  /** Prefijo de los archivos del logotipo para descargar. */
  readonly archivo: string;
}

export const DOMINIO = 'regalalebitcoin.com';
export const DOMINIO_GIFTEM = 'giftembitcoin.com';

const REGALALE: Marca = { id: 'regalale', nombre: 'Regalale Bitcoin', logo: { a: ['REGALALE'], b: 'BITCOIN' }, dominio: DOMINIO, sufijo: '', archivo: 'regalale-bitcoin' };
const REGALALE_TU: Marca = { ...REGALALE, nombre: 'Regálale Bitcoin' };
const GIFTEM: Marca = { id: 'giftem', nombre: 'Gift’em Bitcoin', logo: { a: ['GIFT’EM'], b: 'BITCOIN' }, dominio: DOMINIO_GIFTEM, sufijo: '-en', archivo: 'giftem-bitcoin' };
const GIFTEM_PT: Marca = { id: 'giftem-pt', nombre: 'Gift em Bitcoin', logo: { a: ['GIFT', 'EM'], b: 'BITCOIN' }, dominio: DOMINIO_GIFTEM, sufijo: '-pt', archivo: 'gift-em-bitcoin' };

/** La marca de un idioma. El trato solo cuenta en castellano (el acento sigue al trato). */
export function marcaDe(lang: UiLang, trato: Trato = 'vos'): Marca {
  if (lang === 'en') return GIFTEM;
  if (lang === 'pt') return GIFTEM_PT;
  return lang === 'es' && trato === 'tu' ? REGALALE_TU : REGALALE;
}

export const MARCAS: readonly Marca[] = [REGALALE, GIFTEM, GIFTEM_PT];

/** El nombre de la marca, en cualquiera de sus formas, dentro de un texto (para pintarlo de naranja). */
export const NOMBRE_EN_TEXTO = /(Reg[aá]lale Bitcoin|Gift’em Bitcoin|Gift em Bitcoin)/;

const HOSTS_GIFTEM = [DOMINIO_GIFTEM, `www.${DOMINIO_GIFTEM}`];

/**
 * Quien entra por giftembitcoin.com pasa a regalalebitcoin.com, en inglés (o en portugués si su
 * navegador está en portugués). Las passkeys y lo guardado en el navegador viven en un solo
 * dominio; el otro es la puerta de entrada de la marca. Una página pública va directo a su versión
 * en ese idioma; el resto (regalos, cupones, links de exchanges, panel) conserva la dirección
 * entera, con el # intacto (ahí va la clave del regalo, que nunca llega a ningún servidor). Los
 * cupones, los links de exchanges y el panel llevan el idioma en ?l= si no traían uno; un regalo
 * o una lista, no. Devuelve null si no es ese dominio.
 */
export function entradaGiftem(loc: { readonly hostname: string; readonly pathname: string; readonly search: string; readonly hash: string }, languages: readonly string[]): string | null {
  if (!HOSTS_GIFTEM.includes(loc.hostname.toLowerCase())) return null;
  // El primer idioma del navegador que el sitio habla: si es portugués, portugués; si no, inglés.
  const primero = languages.map((l) => l.toLowerCase().split('-')[0]).find((l) => l === 'pt' || l === 'en' || l === 'es' || l === 'it');
  const lang = primero === 'pt' ? 'pt' : 'en';
  const kind = pageKind(loc.pathname);
  if (kind.kind === 'publica') {
    const path = kind.lang === 'es' ? localizedPath(kind.page, lang) : loc.pathname;
    return `https://${DOMINIO}${path}${loc.search}${loc.hash}`;
  }
  // Un regalo o una lista se abren en el idioma de quien los abre: ahí no se fuerza ninguno.
  const personal = /^\/[rl]\//.test(loc.pathname);
  const params = new URLSearchParams(loc.search);
  if (kind.kind === 'privada' && !personal && !params.has('l')) params.set('l', lang);
  const search = params.toString();
  return `https://${DOMINIO}${loc.pathname}${search === '' ? '' : `?${search}`}${loc.hash}`;
}
