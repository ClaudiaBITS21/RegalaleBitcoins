import type { Equivale } from '@regalale/core';
import { objectText } from '../equivale.ts';
import { useI18n } from '../ui.tsx';

/**
 * El bloque «{De} pensó en regalarte unas zapatillas Adidas… pero prefirió regalarte su valor en
 * bitcoin.» Va solo en la página donde se abre el regalo (debajo de la tarjeta) y en la vista
 * previa de quien regala; nunca en la imagen, la tarjeta imprimible, WhatsApp ni el mail.
 */
export function EquivaleBlock({ equivale, de }: { equivale: Equivale; de: string | null }) {
  const { t, lang } = useI18n();
  const name = de?.trim() ?? '';
  const objeto = objectText(lang, equivale, false);
  return (
    <div class="caja equivale">
      <p>{name === '' ? t('equivale.fraseSinNombre', { objeto }) : t('equivale.frase', { de: name, objeto })}</p>
    </div>
  );
}
