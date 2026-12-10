import { BusinessPage } from './empresas.tsx';
import { MediaPage, mediaCode } from './medios.tsx';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { ExchangeAccountPage } from './exchangeCuenta.tsx';
import { ComparisonPage } from './comparativa.tsx';
import { MediakitPage } from './mediakit.tsx';
import { PricingPage } from './precios.tsx';
import { PrivacyPage } from './privacidad.tsx';
import { BuyPage } from './comprar.tsx';
import { InvitationPage } from './invitacion.tsx';
import { LinkPage } from './vincular.tsx';
import { RefundPage } from './arrepentimiento.tsx';
import { ConectorAutorizarPage } from './admin/ConectorAutorizar.tsx';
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
import { WhyPage } from './porque.tsx';
import { NoCustodyPage } from './sincustodia.tsx';
import { InviteStrip, I18nContext } from './ui.tsx';
import { marcaDe } from './marca.ts';
import { applyHead, applyManifest } from './meta.ts';
import { NotFoundPage } from './noEncontrada.tsx';
import { localizedPath, pageKind, splitLang } from './rutas.ts';
import { AvisoIdioma } from './avisoIdioma.tsx';

const LANG_KEY = 'idioma';

function savedLang(): string | null {
  try {
    return localStorage.getItem(LANG_KEY);
  } catch {
    return null;
  }
}

/** Idioma y trato: lo que eligió la persona ("es-tu" es castellano con tú) o lo que dice el dispositivo. */
export function initialLang(): { lang: UiLang; trato: Trato } {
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

/**
 * La web entera. `fixed` es para el prerender (handoff SEO, 2/12/2026): la dirección, el idioma y
 * el trato, sin mirar el navegador.
 */
/**
 * Idioma y trato de una página pública (bloque 3 del SEO, 2/12/2026): lo dice la dirección. Sin
 * prefijo es castellano, con el trato que eligió la persona o el de su zona.
 */
function pageLang(kind: ReturnType<typeof pageKind>): { lang: UiLang; trato: Trato } | null {
  if (kind.kind !== 'publica') return null;
  if (kind.lang !== 'es') return { lang: kind.lang, trato: browserTrato() };
  return { lang: 'es', trato: savedLang() === 'es-tu' ? 'tu' : savedLang() === 'es' ? 'vos' : browserTrato() };
}

export function App({ fixed }: { readonly fixed?: { readonly path: string; readonly lang: UiLang; readonly trato: Trato } } = {}) {
  const fullPath = fixed?.path ?? window.location.pathname;
  const kind = pageKind(fullPath);
  const [{ lang, trato }, setLangState] = useState(() => fixed ?? pageLang(kind) ?? initialLang());
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const i18n = useMemo(
    () => ({
      lang,
      trato,
      setLang: (l: UiLang, tr: Trato = trato) => {
        try {
          localStorage.setItem(LANG_KEY, l === 'es' && tr === 'tu' ? 'es-tu' : l);
        } catch {
          // Sin almacenamiento (modo privado): el idioma vale solo para esta visita.
        }
        // En una página pública, otro idioma es otra dirección.
        if (kind.kind === 'publica' && l !== kind.lang) {
          window.location.assign(`${localizedPath(kind.page, l)}${window.location.search}`);
          return;
        }
        setLangState({ lang: l, trato: tr });
      },
      t: (key: Parameters<typeof translate>[1], vars?: Readonly<Record<string, string | number>>) => translate(lang, key, vars, trato),
    }),
    [lang, trato, kind],
  );
  // Las páginas públicas se reconocen sin el prefijo de idioma (/en/por-que es /por-que en inglés).
  const path = kind.kind === 'publica' ? splitLang(fullPath).rest : fullPath;
  // Título, descripción, canonical, hreflang e indexación de la página, en el idioma de quien lee.
  useEffect(() => applyHead(fullPath, (k) => translate(lang, k, undefined, trato), ALLOW_MAINNET), [fullPath, lang, trato]);
  // La app instalable lleva el nombre de la marca del idioma (cupones.html tiene su propio manifiesto).
  useEffect(() => {
    if (!/^\/cupones/.test(fullPath)) applyManifest(marcaDe(lang, trato).sufijo);
  }, [fullPath, lang, trato]);
  const claim = /^\/r\/([A-Za-z0-9_-]{22})\/?$/.exec(path);
  const queHago = /^\/r\/([A-Za-z0-9_-]{22})\/que-hago\/?$/.exec(path);
  const list = /^\/l\/([A-Za-z0-9_-]{22})\/?$/.exec(path);
  return (
    <I18nContext.Provider value={i18n}>
      {/* Franja «Te invita…» (exchange o medio): arriba de todo y a todo el ancho, como la de la red de prueba. */}
      {fixed === undefined && <InviteStrip />}
      {fixed === undefined && kind.kind === 'publica' && kind.lang === 'es' && <AvisoIdioma page={kind.page} />}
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
      ) : /^\/admin\/conector\/?$/.test(path) ? (
        <ConectorAutorizarPage />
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
      ) : /^\/medios(\/[A-Za-z0-9]{4,20})?\/?$/.test(path) ? (
        <MediaPage testnet={!ALLOW_MAINNET} code={mediaCode(path)} />
      ) : /^\/empresas\/?$/.test(path) ? (
        <BusinessPage testnet={!ALLOW_MAINNET} />
      ) : /^\/sin-custodia\/?$/.test(path) ? (
        <NoCustodyPage testnet={!ALLOW_MAINNET} />
      ) : kind.kind === 'no_existe' ? (
        <NotFoundPage testnet={!ALLOW_MAINNET} />
      ) : (
        <Home testnet={!ALLOW_MAINNET} />
      )}
    </I18nContext.Provider>
  );
}
