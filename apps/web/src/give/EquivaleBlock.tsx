import type { Equivale } from '@regalale/core';
import { useEffect, useState } from 'preact/hooks';
import { objectText, thisThing } from '../equivale.ts';
import { useI18n } from '../ui.tsx';

/**
 * El bloque «{De} pensó en regalarte unas zapatillas Adidas… pero prefirió regalarte su valor en
 * bitcoin.» Con foto, el artículo cambia («estas zapatillas…») y, sin descripción, dice «esto».
 * Va solo en la página donde se abre el regalo (debajo de la tarjeta) y en la vista previa de
 * quien regala; nunca en la imagen, la tarjeta imprimible, WhatsApp ni el mail.
 */
export function EquivaleBlock({ equivale, de, photo = null }: { equivale: Equivale | null; de: string | null; photo?: string | null }) {
  const { t, lang } = useI18n();
  if (equivale === null && photo === null) return null;
  const name = de?.trim() ?? '';
  const objeto = equivale === null ? thisThing(lang) : objectText(lang, equivale, photo !== null);
  return (
    <div class="caja equivale">
      {photo !== null && <EquivalePhoto src={photo} />}
      <p>{name === '' ? t('equivale.fraseSinNombre', { objeto }) : t('equivale.frase', { de: name, objeto })}</p>
    </div>
  );
}

/**
 * La foto entera, en miniatura; al tocarla se amplía y se cierra tocando afuera, con el botón o con
 * Escape (aj-013, handoff 3/12/2026).
 */
function EquivalePhoto({ src }: { src: string }) {
  const { t } = useI18n();
  const [big, setBig] = useState(false);
  useEffect(() => {
    if (!big) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBig(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [big]);
  return (
    <>
      <button type="button" class="equivale-miniatura" aria-label={t('equivale.ampliar')} onClick={() => setBig(true)}>
        <img class="equivale-foto" src={src} alt="" />
      </button>
      {big && (
        <div class="equivale-ampliada" role="dialog" aria-modal="true" aria-label={t('equivale.ampliar')} onClick={() => setBig(false)}>
          <img src={src} alt="" />
          <button type="button" class="boton boton-contorno" onClick={() => setBig(false)}>
            {t('equivale.cerrar')}
          </button>
        </div>
      )}
    </>
  );
}
