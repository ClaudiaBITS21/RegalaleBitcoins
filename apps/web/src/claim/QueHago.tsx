import { decodeGiftFragment, getNetwork } from '@regalale/core';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { api, type GiftView } from '../api.ts';
import { ALLOW_MAINNET } from '../config.ts';
import { browserCountryCode, browserCriptoyaUrl } from '../pais.ts';
import { sellBlock, useActiveExchange, useInvitingExchange } from '../exchange.ts';
import { VenderExchange } from '../exchangeVender.tsx';
import { openGiftCard } from '../tarjeta.ts';
import { Layout, StepTitle, useI18n } from '../ui.tsx';
import { BitinGuide } from './BitinGuide.tsx';
import { openedByRecipient } from './abierto.ts';
import { GuiaPasos } from './GuiaPasos.tsx';
import { useOwnGift } from './FranjaRegalador.tsx';

// «¿Qué hago con mis bitcoin?» (handoff 30/11/2026), en /r/<id>/que-hago. Primero atesorarlos,
// que es lo que recomendamos; abajo, para quien quiere gastarlos, tres caminos con enlaces que se
// abren aparte (BTC Map y Bitrefill, excepción de docs/contenido.md; CriptoYa, la del 22/10).
// La página no necesita el link del regalo: solo pregunta si ya lo abrió quien lo recibió.

const BTC_MAP = 'https://btcmap.org/';
const BITREFILL = 'https://www.bitrefill.com/';

/** Íconos de trazo, del mismo estilo que los de los montos. */
function Icono({ d }: { readonly d: string }) {
  return (
    <svg class="que-icono" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false">
      <path d={d} fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}
const PIN = 'M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z';
const TARJETA = 'M3 7h18v11H3z M3 11h18 M12 7v11 M12 7c-1.5-3-5-3-5-1s3 1 5 1c2 0 5 1 5-1s-3.5-2-5 1';
const FLECHAS = 'M4 8h14l-3-3 M20 16H6l3 3';

/**
 * La semilla del regalo, si llegó en el fragmento (#…): abre la tarjeta para saber de quién es y si
 * trae un exchange. Se saca de la barra de direcciones, como en el reclamo.
 */
function readSeedOnce(): Uint8Array | null {
  const hash = window.location.hash;
  if (hash.length <= 1) return null;
  history.replaceState(null, '', window.location.pathname + window.location.search);
  try {
    return decodeGiftFragment(hash);
  } catch {
    return null;
  }
}

/** El bloque corto de «Atesoralos» y el enlace a la página entera, para «¡Listo!» y el regalo abierto. */
export function AtesorarCorto({ id, frag, guardar = false }: { readonly id: string; readonly frag: string | null; readonly guardar?: boolean }) {
  const { t } = useI18n();
  return (
    <div class="caja que-corto">
      <strong>{t('que.atesorar.titulo')}</strong>
      <p>{t('que.atesorar.corto')}</p>
      <a href={`/r/${id}/que-hago${frag === null ? '' : `#${frag}`}`}>{t('que.verMas')} →</a>
      {guardar && <p class="texto-suave">{t('que.guardar')}</p>}
    </div>
  );
}

export function QueHagoPage({ id }: { readonly id: string }) {
  const { t } = useI18n();
  const [gift, setGift] = useState<GiftView | null>(null);
  const [failed, setFailed] = useState(false);
  const [guia, setGuia] = useState(false);
  const [criptoya] = useState(browserCriptoyaUrl);
  const [seed] = useState(readSeedOnce);
  const [country] = useState(browserCountryCode);
  const visitEx = useInvitingExchange();
  // La sección es de quien recibe: quien regaló vuelve al regalo, donde está su franja (1/12/2026).
  const own = useOwnGift(id);

  useEffect(() => {
    api.gift(id).then(
      // Con la semilla, la tarjeta abierta (de quién es y el exchange); si no abre, la vista sin ella.
      (g) => (seed === null ? Promise.resolve(g) : openGiftCard(g, seed).catch(() => g)).then(setGift),
      () => setFailed(true),
    );
  }, [id]);

  const giftEx = useActiveExchange(gift?.ex ?? null);
  const variante = gift === null ? null : sellBlock(gift, giftEx, visitEx, country);
  const shown = variante === null ? null : variante === 'invita' ? visitEx : giftEx;

  let testnet = !ALLOW_MAINNET;
  if (gift !== null) {
    try {
      testnet = getNetwork(gift.red, { allowMainnet: ALLOW_MAINNET }).name !== 'mainnet';
    } catch {
      testnet = true;
    }
  }

  let body;
  if (gift === null && !failed) {
    body = <p class="texto-suave">{t('reclamo.cargando')}</p>;
  } else if (gift === null || !openedByRecipient(gift) || own !== null) {
    body = (
      <div class="paso">
        <StepTitle>{t('que.titulo')}</StepTitle>
        {own === null && <p>{t('que.noAbierto')}</p>}
        <a href={`/r/${id}`}>{t('que.volver')}</a>
      </div>
    );
  } else if (guia) {
    body = (
      <div class="paso">
        <StepTitle>{t('guia.titulo')}</StepTitle>
        <GuiaPasos ultimo={t('que.exchange.final')} />
        <button type="button" class="boton-texto" onClick={() => setGuia(false)}>
          ← {t('que.titulo')}
        </button>
      </div>
    );
  } else {
    const camino = (icono: string, titulo: string, texto: string, href: string | null, boton: string, nota: string, antes: ComponentChildren = null) => (
      <article class="caja que-camino">
        <Icono d={icono} />
        <h3>{titulo}</h3>
        <p>{texto}</p>
        {antes}
        {href !== null && (
          <a class="boton boton-contorno" href={href} target="_blank" rel="noopener noreferrer">
            {boton}
          </a>
        )}
        {href !== null && <p class="texto-suave que-nota">{nota}</p>}
      </article>
    );
    body = (
      <div class="paso que-hago">
        <StepTitle>{t('que.titulo')}</StepTitle>
        <section class="caja que-atesorar">
          <p class="kicker">{t('que.atesorar.etiqueta')}</p>
          <h2>{t('que.atesorar.titulo')}</h2>
          <p>{t('que.atesorar.intro')}</p>
          <ul>
            {(['1', '2', '3', '4'] as const).map((n) => (
              <li key={n}>
                <strong>{t(`que.atesorar.${n}t`)}</strong> {t(`que.atesorar.${n}d`)}
              </li>
            ))}
          </ul>
          <p>{t('que.atesorar.sintesis')}</p>
          <button type="button" class="boton-texto" onClick={() => setGuia(true)}>
            {t('que.exchange.linea')} →
          </button>
        </section>
        <h2 class="que-gastar">{t('que.gastar.titulo')}</h2>
        <div class="que-caminos">
          {camino(PIN, t('que.zona.titulo'), t('que.zona.texto'), BTC_MAP, t('que.zona.boton'), t('que.zona.nota'))}
          {camino(TARJETA, t('que.canje.titulo'), t('que.canje.texto'), BITREFILL, t('que.canje.boton'), t('que.canje.nota'))}
          {/* Fuera de los países de CriptoYa, solo el texto: el directorio de bitcoin.org no tiene
              secciones para España, Italia ni EE.UU. (revisado el 1/12/2026; punto 8 del handoff). */}
          {camino(
            FLECHAS,
            t('que.vender.titulo'),
            t('que.vender.texto'),
            criptoya,
            t('regalar.sinBtc.compararLink'),
            t('que.vender.nota'),
            // Con el plus, el exchange del regalo (o el que invitó a esta visita) va antes del botón.
            variante !== null && shown !== null ? <VenderExchange variante={variante} nombre={shown.nombre} logo={shown.logo} link={shown.linkCompra} de={gift.de} /> : null,
          )}
        </div>
        <a href={`/r/${id}`}>{t('que.volver')}</a>
      </div>
    );
  }
  return (
    <Layout testnet={testnet}>
      {gift !== null && openedByRecipient(gift) && own === null && <BitinGuide scene={guia ? 'guia' : 'opciones'} />}
      {body}
    </Layout>
  );
}
