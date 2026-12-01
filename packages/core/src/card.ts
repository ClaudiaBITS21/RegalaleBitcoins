import { base64urlnopad } from '@scure/base';
import { CoreError } from './errors.ts';

// La tarjeta de un regalo (para quién, de quién y el mensaje), cifrada en el navegador con una
// clave que sale de la semilla del regalo, la misma que va en el link (Claudia, 08/11/2026). El
// servidor guarda solo el resultado y no puede leerlo: lo abre quien tiene el link, y quien regala
// (que vuelve a derivar la semilla desde su clave maestra). Ver docs/derivacion.md, "Tarjeta".
//
//   clave     = HKDF-SHA256(semilla del regalo [16 bytes], salt vacío, info "regalalebitcoins/tarjeta/v1/aes-gcm")
//   cifrado   = AES-256-GCM, IV de 12 bytes al azar, AAD = "regalalebitcoins/tarjeta/v1" || dirección del regalo (ASCII)
//   contenido = JSON UTF-8 {"para":…, "de":…, "mensaje":…} y, si quien regala dijo a qué equivale el
//               monto, "equivale":{"articulo":"ms"|"fs"|"mp"|"fp","texto":…} (desde el 29/11/2026);
//               si quien regala llegó por el link de un exchange, "ex":"<slug>" (29/11/2026) y, junto
//               a él, si eligió recomendarlo a quien recibe, "rec":true|false (1/12/2026)
//   formato   = "t1." + base64url(iv) + "." + base64url(cifrado+tag)

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });
export const CARD_VERSION = 't1';
const HKDF_INFO = enc.encode('regalalebitcoins/tarjeta/v1/aes-gcm');
const AAD_PREFIX = enc.encode('regalalebitcoins/tarjeta/v1');

/**
 * A qué equivale el monto (handoff 2026-11-29, «equivale a…»): un objeto en el que pensó quien
 * regala. El artículo va como género y número (masculino/femenino, singular/plural) para que cada
 * idioma arme su frase: «unas zapatillas», «estas zapatillas», «las zapatillas».
 */
export type Articulo = 'ms' | 'fs' | 'mp' | 'fp';
export const ARTICULOS: readonly Articulo[] = ['ms', 'fs', 'mp', 'fp'];
export const EQUIVALE_MAX = 40;
export interface Equivale {
  readonly articulo: Articulo;
  readonly texto: string;
}

export interface CardText {
  readonly para: string;
  readonly de: string | null;
  readonly mensaje: string;
  /** Opcional: si no está, el JSON es el mismo de siempre (y el vector no cambia). */
  readonly equivale?: Equivale | null;
  /**
   * El exchange por cuyo link llegó quien regala (plan de exchanges, E2/E7): va cifrado, así el
   * servidor no sabe qué regalos vinieron de qué exchange; lo lee quien recibe al abrir.
   */
  readonly ex?: string | null;
  /**
   * Si quien regala le recomienda ese exchange a quien recibe (handoff 1/12/2026, punto 5). Solo
   * con `ex`; sin respuesta, no va.
   */
  readonly recomienda?: boolean | null;
}

const EX_SLUG = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;

const isEquivale = (v: unknown): v is Equivale => {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as { articulo?: unknown; texto?: unknown };
  return typeof o.articulo === 'string' && (ARTICULOS as readonly string[]).includes(o.articulo) && typeof o.texto === 'string' && o.texto.trim() !== '' && [...o.texto].length <= EQUIVALE_MAX;
};

function subtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle;
  if (s === undefined) throw new CoreError('NO_SECURE_RANDOM', 'Este entorno no tiene WebCrypto.');
  return s;
}

const aad = (address: string): Uint8Array => {
  const a = enc.encode(address);
  const out = new Uint8Array(AAD_PREFIX.length + a.length);
  out.set(AAD_PREFIX);
  out.set(a, AAD_PREFIX.length);
  return out;
};

async function cardKey(seed: Uint8Array): Promise<CryptoKey> {
  if (seed.length !== 16) throw new CoreError('INVALID_ENTROPY', 'La semilla del regalo tiene que tener 16 bytes.');
  const base = await subtle().importKey('raw', seed as BufferSource, 'HKDF', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: HKDF_INFO as BufferSource },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Cifra la tarjeta. `iv` solo para los vectores de prueba: en uso real, al azar. */
export async function sealCard(seed: Uint8Array, address: string, card: CardText, iv: Uint8Array = globalThis.crypto.getRandomValues(new Uint8Array(12))): Promise<string> {
  if (iv.length !== 12) throw new CoreError('INVALID_CARD', 'IV inválido.');
  if (card.equivale != null && !isEquivale(card.equivale)) throw new CoreError('INVALID_CARD', 'Equivalencia inválida.');
  if (card.ex != null && !EX_SLUG.test(card.ex)) throw new CoreError('INVALID_CARD', 'Exchange inválido.');
  if (card.recomienda != null && card.ex == null) throw new CoreError('INVALID_CARD', 'Recomendación sin exchange.');
  const body = {
    para: card.para,
    de: card.de,
    mensaje: card.mensaje,
    ...(card.equivale == null ? {} : { equivale: { articulo: card.equivale.articulo, texto: card.equivale.texto } }),
    ...(card.ex == null ? {} : { ex: card.ex }),
    ...(card.ex == null || card.recomienda == null ? {} : { rec: card.recomienda }),
  };
  const plain = enc.encode(JSON.stringify(body));
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: iv as BufferSource, additionalData: aad(address) as BufferSource }, await cardKey(seed), plain as BufferSource));
  return `${CARD_VERSION}.${base64urlnopad.encode(iv)}.${base64urlnopad.encode(ct)}`;
}

/** Abre la tarjeta. Falla si la semilla o la dirección no corresponden, o si está alterada. */
export async function openCard(seed: Uint8Array, address: string, sealed: string): Promise<CardText> {
  const parts = sealed.split('.');
  if (parts.length !== 3 || parts[0] !== CARD_VERSION) throw new CoreError('INVALID_CARD', 'Formato de tarjeta desconocido.');
  let iv: Uint8Array;
  let ct: Uint8Array;
  try {
    iv = base64urlnopad.decode(parts[1] as string);
    ct = base64urlnopad.decode(parts[2] as string);
  } catch {
    throw new CoreError('INVALID_CARD', 'Tarjeta dañada.');
  }
  if (iv.length !== 12) throw new CoreError('INVALID_CARD', 'Tarjeta dañada.');
  let plain: Uint8Array;
  try {
    plain = new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: iv as BufferSource, additionalData: aad(address) as BufferSource }, await cardKey(seed), ct as BufferSource));
  } catch {
    throw new CoreError('INVALID_CARD', 'La tarjeta no se puede abrir con este link.');
  }
  const o = JSON.parse(dec.decode(plain)) as { para?: unknown; de?: unknown; mensaje?: unknown; equivale?: unknown; ex?: unknown; rec?: unknown };
  if (typeof o.para !== 'string' || typeof o.mensaje !== 'string' || (o.de !== null && typeof o.de !== 'string')) throw new CoreError('INVALID_CARD', 'Tarjeta dañada.');
  if (o.equivale !== undefined && o.equivale !== null && !isEquivale(o.equivale)) throw new CoreError('INVALID_CARD', 'Tarjeta dañada.');
  if (o.ex !== undefined && o.ex !== null && (typeof o.ex !== 'string' || !EX_SLUG.test(o.ex))) throw new CoreError('INVALID_CARD', 'Tarjeta dañada.');
  if (o.rec !== undefined && (typeof o.rec !== 'boolean' || typeof o.ex !== 'string')) throw new CoreError('INVALID_CARD', 'Tarjeta dañada.');
  return {
    para: o.para,
    de: o.de,
    mensaje: o.mensaje,
    ...(o.equivale == null ? {} : { equivale: { articulo: o.equivale.articulo, texto: o.equivale.texto } }),
    ...(typeof o.ex === 'string' ? { ex: o.ex } : {}),
    ...(typeof o.rec === 'boolean' ? { recomienda: o.rec } : {}),
  };
}

/** Si un texto tiene la forma de una tarjeta cifrada. */
export const isSealedCard = (v: string): boolean => /^t1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22,}$/.test(v);
