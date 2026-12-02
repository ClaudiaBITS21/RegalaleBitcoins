import { BusinessPage } from './empresas.tsx';
import '@fontsource/bricolage-grotesque/latin-600.css';
import '@fontsource/bricolage-grotesque/latin-800.css';
import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-500.css';
import '@fontsource/dm-sans/latin-700.css';
import '@fontsource/caveat/latin-700.css';
import './styles.css';
import { render } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { ExchangeAccountPage } from './exchangeCuenta.tsx';
import { captureOrigin } from './origen.ts';
import { countEvent } from './eventos.ts';
import { ComparisonPage } from './comparativa.tsx';
import { MediakitPage } from './mediakit.tsx';
import { PricingPage } from './precios.tsx';
import { PrivacyPage } from './privacidad.tsx';
import { BuyPage } from './comprar.tsx';
import { InvitationPage } from './invitacion.tsx';
import { LinkPage } from './vincular.tsx';
import { RefundPage } from './arrepentimiento.tsx';
import { ClaimPage } from './claim/ClaimPage.tsx';
import { QueHagoPage } from './claim/QueHago.tsx';
import { GivePage } from './give/GivePage.tsx';
import { ALLOW_MAINNET } from './config.ts';
import { Home } from './home.tsx';
import { detectLang, translate, UI_LANGS, type UiLang } from './i18n/index.ts';
import { browserTrato, type Trato } from './i18n/trato.ts';
import { OpenGiftPage } from './open.tsx';
import { CuponesPage } from './admin/CuponesPage.tsx';
import { AdminPage } from './admin/AdminPage.tsx';
import { ContributionPage } from './lists/ContributionPage.tsx';
import { ListPage } from './lists/ListPage.tsx';
import { NewListPage } from './lists/NewListPage.tsx';
import { PanelPage } from './panel/PanelPage.tsx';
import { listenForInstall } from './pwa.ts';
import { WhyPage } from './porque.tsx';
import { NoCustodyPage } from './sincustodia.tsx';
import { I18nContext } from './ui.tsx';
import { applyHead } from './meta.ts';
import { NotFoundPage } from './noEncontrada.tsx';
import { pageKind } from './rutas.ts';

const LANG_KEY = 'idioma';

function savedLang(): string | null {
  try {
    return localStorage.getItem(LANG_KEY);
  } catch {
    return null;
  }
}

/** Idioma y trato: lo que eligió la persona ("es-tu" es castellano con tú) o lo que dice el dispositivo. */
function initialLang(): { lang: UiLang; trato: Trato } {
  // Un link compartido en un idioma (?l=en, el de un cupón: Claudia, 04/11/2026) abre la página en
  // ese idioma, sin guardarlo: la próxima visita vuelve a lo que eligió la persona.
  const pedido = new URLSearchParams(window.location.search).get('l');
  if (pedido === 'es-tu') return { lang: 'es', trato: 'tu' };
  if (pedido === 'es') return { lang: 'es', trato: browserTrato() };
  if (pedido !== null && (UI_LANGS as readonly string[]).includes(pedido)) return { lang: pedido as UiLang, trato: browserTrato() };
  const saved = savedLang();
  if (saved === 'es-tu') return { lang: 'es', trato: 'tu' };
  if (saved === 'es') return { lang: 'es', trato: 'vos' };
  return { lang: detectLang(saved, navigator.languages ?? [navigator.language]), trato: browserTrato() };
}

function App() {
  const [{ lang, trato }, setLangState] = useState(initialLang);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const i18n = useMemo(
    () => ({
      lang,
      trato,
      setLang: (l: UiLang, tr: Trato = trato) => {
        setLangState({ lang: l, trato: tr });
        try {
          localStorage.setItem(LANG_KEY, l === 'es' && tr === 'tu' ? 'es-tu' : l);
        } catch {
          // Sin almacenamiento (modo privado): el idioma vale solo para esta visita.
        }
      },
      t: (key: Parameters<typeof translate>[1], vars?: Readonly<Record<string, string | number>>) => translate(lang, key, vars, trato),
    }),
    [lang, trato],
  );
  const path = window.location.pathname;
  // Título, descripción, canonical e indexación de la página, en el idioma de quien lee.
  useEffect(() => applyHead(path, (k) => translate(lang, k, undefined, trato), ALLOW_MAINNET), [path, lang, trato]);
  const claim = /^\/r\/([A-Za-z0-9_-]{22})\/?$/.exec(path);
  const queHago = /^\/r\/([A-Za-z0-9_-]{22})\/que-hago\/?$/.exec(path);
  const list = /^\/l\/([A-Za-z0-9_-]{22})\/?$/.exec(path);
  return (
    <I18nContext.Provider value={i18n}>
      {claim?.[1] !== undefined ? (
        <ClaimPage id={claim[1]} />
      ) : queHago?.[1] !== undefined ? (
        <QueHagoPage id={queHago[1]} />
      ) : list?.[1] !== undefined ? (
        <ListPage id={list[1]} />
      ) : /^\/listas\/nueva\/?$/.test(path) ? (
        <NewListPage />
      ) : /^\/aporte\/?$/.test(path) ? (
        <ContributionPage />
      ) : /^\/regalar\/?$/.test(path) ? (
        <GivePage />
      ) : /^\/admin\/?$/.test(path) ? (
        <AdminPage />
      ) : /^\/cupones(\.html)?\/?$/.test(path) ? (
        <CuponesPage />
      ) : /^\/panel\/?$/.test(path) ? (
        <PanelPage />
      ) : /^\/abrir\/?$/.test(path) ? (
        <OpenGiftPage />
      ) : /^\/por-que\/?$/.test(path) ? (
        <WhyPage testnet={!ALLOW_MAINNET} />
      ) : /^\/arrepentimiento\/?$/.test(path) ? (
        <RefundPage testnet={!ALLOW_MAINNET} />
      ) : /^\/vincular\/?$/.test(path) ? (
        <LinkPage testnet={!ALLOW_MAINNET} />
      ) : /^\/c\/[A-HJKMNP-Za-hjkmnp-z2-9]{5}\/?$/.test(path) ? (
        <InvitationPage testnet={!ALLOW_MAINNET} code={(path.split('/')[2] as string).toUpperCase()} short />
      ) : /^\/invitacion\/[A-Za-z0-9]{4,24}\/?$/.test(path) ? (
        <InvitationPage testnet={!ALLOW_MAINNET} code={path.split('/')[2] as string} />
      ) : /^\/comprar\/?$/.test(path) ? (
        <BuyPage testnet={!ALLOW_MAINNET} />
      ) : /^\/precios\/?$/.test(path) ? (
        <PricingPage testnet={!ALLOW_MAINNET} />
      ) : /^\/mediakit\/?$/.test(path) ? (
        <MediakitPage />
      ) : /^\/privacidad\/?$/.test(path) ? (
        <PrivacyPage />
      ) : /^\/comparativa\/?$/.test(path) ? (
        <ComparisonPage testnet={!ALLOW_MAINNET} />
      ) : /^\/exchange\/?$/.test(path) ? (
        <ExchangeAccountPage testnet={!ALLOW_MAINNET} />
      ) : /^\/empresas\/?$/.test(path) ? (
        <BusinessPage testnet={!ALLOW_MAINNET} />
      ) : /^\/sin-custodia\/?$/.test(path) ? (
        <NoCustodyPage testnet={!ALLOW_MAINNET} />
      ) : pageKind(path).kind === 'no_existe' ? (
        <NotFoundPage testnet={!ALLOW_MAINNET} />
      ) : (
        <Home testnet={!ALLOW_MAINNET} />
      )}
    </I18nContext.Provider>
  );
}

listenForInstall();
// Las passkeys quedan atadas a regalalebitcoin.com (opción A de Rodolfo, 21/10): quien entra por
// el dominio de Firebase pasa al .com en la misma página, con el # intacto (ahí va la clave del
// regalo, que nunca llega a ningún servidor).
if (ALLOW_MAINNET && (window.location.hostname === 'regalalebitcoins.web.app' || window.location.hostname === 'regalalebitcoins.firebaseapp.com')) {
  window.location.replace(`https://regalalebitcoin.com${window.location.pathname}${window.location.search}${window.location.hash}`);
} else {
  captureOrigin();
  // El link de un exchange (/de/<slug>) ya quedó anotado como origen: se ve la home de siempre.
  if (/^\/de\/[a-z0-9-]{1,32}\/?$/.test(window.location.pathname)) window.history.replaceState(null, '', `/${window.location.search}`);
  // El panel de administración no es una visita a contar.
  if (!/^\/(admin|cupones)/.test(window.location.pathname)) countEvent('visita');
  render(<App />, document.getElementById('app') as HTMLElement);
}
