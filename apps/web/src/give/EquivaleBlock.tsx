import type { Equivale } from '@regalale/core';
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
      {photo !== null && <img class="equivale-foto" src={photo} alt="" />}
      <p>{name === '' ? t('equivale.fraseSinNombre', { objeto }) : t('equivale.frase', { de: name, objeto })}</p>
    </div>
  );
}
