import { detectLang } from './i18n/index.ts';
import { localizedPath, pageKind, type PageLang, PREFIXED_LANGS, type PrefixedLang, splitLang } from './rutas.ts';

// El idioma en la dirección (bloque 3 del SEO, 2/12/2026). Funciones puras, probadas en test/.

const isPrefixed = (v: string | null): v is PrefixedLang => v !== null && (PREFIXED_LANGS as readonly string[]).includes(v);

/**
 * Adónde ir antes de dibujar: una página pública en castellano, para quien llegó con ?l=en (un link
 * compartido en un idioma) o eligió otro idioma con el selector, pasa a su versión. Si no, null.
 */
export function languageRedirect(pathname: string, search: string, saved: string | null): string | null {
  const kind = pageKind(pathname);
  if (kind.kind !== 'publica' || kind.lang !== 'es') return null;
  const params = new URLSearchParams(search);
  const pedido = params.get('l');
  if (isPrefixed(pedido)) {
    params.delete('l');
    const rest = params.toString();
    return `${localizedPath(kind.page, pedido)}${rest === '' ? '' : `?${rest}`}`;
  }
  if (pedido !== null) return null; // ?l=es o es-tu: castellano, acá mismo
  return isPrefixed(saved) ? `${localizedPath(kind.page, saved)}${search}` : null;
}

/** El idioma de la visita, para los links: el de la dirección si tiene prefijo; si no, el elegido. */
export function visitLang(pathname: string, saved: string | null): PageLang {
  const { lang } = splitLang(pathname);
  if (lang !== null) return lang;
  return isPrefixed(saved) ? saved : 'es';
}

/** El idioma a ofrecer, o null si no hay que mostrar el aviso. */
export function offeredLang(saved: string | null, browser: readonly string[], closed: boolean): PrefixedLang | null {
  if (saved !== null || closed) return null;
  const l = detectLang(null, browser);
  return l === 'es' ? null : l;
}
