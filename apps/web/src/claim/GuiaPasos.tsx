import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import shotStart from '../capturas/bluewallet-1-inicio-2026-10-28.webp';
import shotAdd from '../capturas/bluewallet-2-anadir-2026-10-28.webp';
import shotWallet from '../capturas/bluewallet-3-cartera-2026-10-28.webp';
import shotInside from '../capturas/bluewallet-4-dentro-2026-10-28.webp';
import shotReceive from '../capturas/bluewallet-5-recibir-2026-10-28.webp';
import appStoreEn from '../insignias/app-store-en.svg';
import appStoreEs from '../insignias/app-store-es.svg';
import appStorePt from '../insignias/app-store-pt.svg';
import googlePlayEn from '../insignias/google-play-en.svg';
import googlePlayEs from '../insignias/google-play-es.svg';
import googlePlayPt from '../insignias/google-play-pt.svg';
import type { UiLang } from '../i18n/index.ts';
import { installWay } from '../pwa.ts';
import { Notice, useI18n } from '../ui.tsx';

// Guía para crear la billetera BlueWallet, paso a paso. La usan el reclamo y «¿Qué hago con mis
// bitcoin?» (handoff 30/11/2026), cada una con su último paso.

/** BlueWallet en las tiendas oficiales (handoff 25/10/2026). */
const APP_STORE = 'https://apps.apple.com/app/bluewallet-bitcoin-wallet/id1376878040';
const GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=io.bluewallet.bluewallet';

/**
 * Insignias oficiales de las tiendas según el idioma, sin modificar (SVG autoalojados). Ninguna de
 * las dos tiene versión en italiano: va la de inglés.
 */
const BADGES: Readonly<Record<UiLang, { appStore: string; googlePlay: string }>> = {
  es: { appStore: appStoreEs, googlePlay: googlePlayEs },
  pt: { appStore: appStorePt, googlePlay: googlePlayPt },
  en: { appStore: appStoreEn, googlePlay: googlePlayEn },
  it: { appStore: appStoreEn, googlePlay: googlePlayEn },
};

/**
 * Capturas de BlueWallet en español (Android, 28/10/2026), recortadas, con el QR y la dirección
 * borrosos. Si BlueWallet cambia su interfaz, se vuelven a sacar.
 */
const SHOTS = [shotStart, shotAdd, shotWallet, shotInside, shotReceive] as const;

/** Un paso de la guía con su captura en miniatura al costado; tocarla la agranda. */
function GuideStep({ text, shot, alt }: { text: string; shot: string; alt: string }) {
  const [big, setBig] = useState(false);
  return (
    <li>
      <div class={`guia-paso${big ? ' guia-paso-abierto' : ''}`}>
        <button type="button" class="captura" aria-expanded={big} onClick={() => setBig(!big)}>
          <img src={shot} alt={alt} loading="lazy" />
        </button>
        {text}
      </div>
    </li>
  );
}

/** Las dos tiendas, la del sistema del celu primero. */
function StoreLinks() {
  const { t, lang } = useI18n();
  const [way] = useState(() => installWay(navigator.userAgent, navigator.maxTouchPoints ?? 0));
  const badge = (key: string, url: string, src: string, alt: string) => (
    <a key={key} class="tienda tienda-insignia" href={url} target="_blank" rel="noopener noreferrer">
      <img src={src} alt={alt} height={48} />
    </a>
  );
  const appStore = badge('app-store', APP_STORE, BADGES[lang].appStore, t('guia.appStore'));
  const googlePlay = badge('google-play', GOOGLE_PLAY, BADGES[lang].googlePlay, t('guia.googlePlay'));
  return <span class="tiendas">{way === 'android' ? [googlePlay, appStore] : [appStore, googlePlay]}</span>;
}

/**
 * Los pasos de la guía. `ultimo` es el paso final (en el reclamo, volver acá a pegar la dirección;
 * para quien los tiene en un exchange, mandarlos ahí). `otras` va debajo de las tiendas.
 */
export function GuiaPasos({ ultimo, otras }: { readonly ultimo: string; readonly otras?: ComponentChildren }) {
  const { t } = useI18n();
  return (
    <ol class="guia">
      <li>
        {t('guia.paso1')}
        <StoreLinks />
        {otras}
      </li>
      <GuideStep text={t('guia.paso2')} shot={SHOTS[0]} alt={t('guia.captura1')} />
      <GuideStep text={t('guia.paso3')} shot={SHOTS[1]} alt={t('guia.captura2')} />
      <GuideStep text={t('guia.paso5')} shot={SHOTS[2]} alt={t('guia.captura3')} />
      {/* Las 12 palabras, sin captura a propósito: es la pantalla que nadie tiene que fotografiar.
          BlueWallet no las muestra al crear la billetera: están en ⋯ → exportar/respaldar (Rodolfo, 15/12/2026). */}
      <li>
        <strong>{t('guia.paso4')}</strong>
        <Notice>{t('guia.distintas')}</Notice>
      </li>
      <GuideStep text={t('guia.paso6')} shot={SHOTS[3]} alt={t('guia.captura4')} />
      <GuideStep text={t('guia.paso7')} shot={SHOTS[4]} alt={t('guia.captura5')} />
      <li>{ultimo}</li>
    </ol>
  );
}
