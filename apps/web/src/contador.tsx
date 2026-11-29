import { useEffect, useState } from 'preact/hooks';
import { api } from './api.ts';
import { formatMilestone } from './format.ts';
import { useI18n } from './ui.tsx';

/**
 * Contador de regalos realizados (handoff 2026-11-29), en «¿Por qué Bitcoin?» (decisión de la
 * responsable, 29/11). Dato de apoyo: no aparece hasta que la API da un hito (piso de 1,05
 * millones de sats) y no lleva fecha ni equivalente en dólares. Abajo, cómo se cuenta.
 */
export function GiftCounter() {
  const { t, lang } = useI18n();
  const [hito, setHito] = useState<bigint | null>(null);
  useEffect(() => {
    api
      .counter()
      .then((r) => setHito(r.hito === null ? null : BigInt(r.hito)))
      .catch(() => setHito(null));
  }, []);
  if (hito === null) return null;
  return (
    <section class="seccion contador" aria-label={t('porque.contador.leyenda')}>
      <p class="contador-monto">{t('porque.contador.monto', { monto: formatMilestone(hito, lang) })}</p>
      <p class="contador-leyenda">{t('porque.contador.leyenda')}</p>
      <details class="contador-como">
        <summary>{t('porque.contador.como')}</summary>
        <p>{t('porque.contador.intro')}</p>
        <ul>
          <li>{t('porque.contador.p1')}</li>
          <li>{t('porque.contador.p2')}</li>
          <li>{t('porque.contador.p3')}</li>
          <li>{t('porque.contador.p4')}</li>
          <li>{t('porque.contador.p5')}</li>
        </ul>
      </details>
    </section>
  );
}
