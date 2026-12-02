import { useEffect, useState } from 'preact/hooks';
import { offeredLang } from './idiomaUrl.ts';
import { localizedPath, type PrefixedLang, type PublicPage } from './rutas.ts';

// Aviso de idioma (bloque 3 del SEO, 2/12/2026, opción elegida por la responsable): una página sin
// prefijo está siempre en castellano. A quien tiene el navegador en inglés, portugués o italiano y
// no eligió idioma, un aviso chico arriba le ofrece su versión. Va escrito en su idioma.

const TEXTO: Readonly<Record<PrefixedLang, { texto: string; link: string; cerrar: string }>> = {
  en: { texto: 'This page is in Spanish.', link: 'View in English', cerrar: 'Close' },
  pt: { texto: 'Esta página está em espanhol.', link: 'Ver em português', cerrar: 'Fechar' },
  it: { texto: 'Questa pagina è in spagnolo.', link: 'Vedi in italiano', cerrar: 'Chiudi' },
};
const CERRADO = 'regalale.avisoIdioma';

export function AvisoIdioma({ page }: { readonly page: PublicPage }) {
  const [lang, setLang] = useState<PrefixedLang | null>(null);
  useEffect(() => {
    let saved: string | null = null;
    let closed = false;
    try {
      saved = localStorage.getItem('idioma');
      closed = sessionStorage.getItem(CERRADO) !== null;
    } catch {
      // Sin almacenamiento: se decide solo por el navegador.
    }
    setLang(offeredLang(saved, navigator.languages ?? [navigator.language], closed));
  }, []);
  if (lang === null) return null;
  const x = TEXTO[lang];
  return (
    <p class="aviso-idioma" lang={lang} role="note">
      <span>{x.texto}</span> <a href={`${localizedPath(page, lang)}${window.location.search}`}>{x.link} →</a>
      <button
        type="button"
        class="aviso-idioma-cerrar"
        aria-label={x.cerrar}
        onClick={() => {
          try {
            sessionStorage.setItem(CERRADO, '1');
          } catch {
            // Se cierra solo por ahora.
          }
          setLang(null);
        }}
      >
        ×
      </button>
    </p>
  );
}
