import '@fontsource/bricolage-grotesque/latin-600.css';
import '@fontsource/bricolage-grotesque/latin-800.css';
import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-500.css';
import '@fontsource/dm-sans/latin-700.css';
import '@fontsource/caveat/latin-700.css';
import './styles.css';
import { render } from 'preact';
import { App } from './app.tsx';
import { ALLOW_MAINNET } from './config.ts';
import { countEvent } from './eventos.ts';
import { captureOrigin } from './origen.ts';
import { listenForInstall } from './pwa.ts';
import { languageRedirect, visitLang } from './idiomaUrl.ts';
import { localizeHref } from './rutas.ts';

listenForInstall();
// Las passkeys quedan atadas a regalalebitcoin.com (opción A de Rodolfo, 21/10): quien entra por
// el dominio de Firebase pasa al .com en la misma página, con el # intacto (ahí va la clave del
// regalo, que nunca llega a ningún servidor).
if (ALLOW_MAINNET && (window.location.hostname === 'regalalebitcoins.web.app' || window.location.hostname === 'regalalebitcoins.firebaseapp.com')) {
  window.location.replace(`https://regalalebitcoin.com${window.location.pathname}${window.location.search}${window.location.hash}`);
} else {
  // La propuesta para medios la abre el medio, no su audiencia: no fija el origen ni cuenta la visita.
  const medios = /^\/medios(\/|$)/.test(window.location.pathname);
  if (!medios) captureOrigin();
  // El link de un exchange (/de/<slug>) ya quedó anotado como origen: se ve la home de siempre.
  if (/^\/de\/[a-z0-9-]{1,32}\/?$/.test(window.location.pathname)) window.history.replaceState(null, '', `/${window.location.search}`);
  // Una página pública en castellano, para quien eligió otro idioma (o llegó con ?l=en): su versión.
  const destino = languageRedirect(window.location.pathname, window.location.search, savedChoice());
  if (destino !== null) {
    window.location.replace(`${destino}${window.location.hash}`);
  } else {
    // El panel de administración no es una visita a contar.
    if (!medios && !/^\/(admin|cupones)/.test(window.location.pathname)) countEvent('visita');
    // Los links a páginas públicas llevan al idioma de la visita (los componentes los escriben en castellano).
    const keepLang = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="/"]');
      if (a == null) return;
      const lang = visitLang(window.location.pathname, savedChoice());
      const href = a.getAttribute('href') as string;
      const next = localizeHref(href, lang);
      if (next !== href) a.setAttribute('href', next);
    };
    document.addEventListener('click', keepLang, true);
    document.addEventListener('auxclick', keepLang, true);
    render(<App />, document.getElementById('app') as HTMLElement);
  }
}

function savedChoice(): string | null {
  try {
    return localStorage.getItem('idioma');
  } catch {
    return null;
  }
}
