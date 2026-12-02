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
