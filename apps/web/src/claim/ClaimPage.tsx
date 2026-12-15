import { decodeGiftFragment, encodeGiftFragment, type Destination, type Equivale, getNetwork, type GiftWallet, isCoreError, multisigGiftWallet, type Network, openGiftWallet } from '@regalale/core';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ApiFailure, api, type GiftView } from '../api.ts';
import { countEvent } from '../eventos.ts';
import { ALLOW_MAINNET } from '../config.ts';
import { explorerTxUrl, formatSats, formatUsd, formatWhole, satsToUsd } from '../format.ts';
import { giftValueText } from '../valorRegalo.ts';
import { GiftCardArt } from '../content/GiftCardArt.tsx';
import { occasionLabel } from '../content/occasions.ts';
import type { Key, UiLang } from '../i18n/index.ts';
import { Button, Layout, Notice, StepTitle, useI18n } from '../ui.tsx';
import { AddressStep } from './AddressStep.tsx';
import { Bitin, type BitinEscena, BitinVolver } from './Bitin.tsx';
import { ConfirmStep } from './ConfirmStep.tsx';
import { WordsStep } from './WordsStep.tsx';
import { GuiaPasos } from './GuiaPasos.tsx';
import { openedByRecipient } from './abierto.ts';
import { AtesorarCorto } from './QueHago.tsx';
import { FranjaRegalador, ResendStep, useOwnGift } from './FranjaRegalador.tsx';
import type { MadeGift } from '../give/GivePage.tsx';
import { usePasosHistorial } from '../pasosHistorial.ts';
import { RecuperarComun } from '../recupero/RecuperarComun.tsx';
import { openGiftCard } from '../tarjeta.ts';
import { ofTheObject } from '../equivale.ts';
import { EquivaleBlock } from '../give/EquivaleBlock.tsx';

type Step = 'regalo' | 'palabras' | 'billetera' | 'guia' | 'direccion' | 'confirmar' | 'listo';
type LoadError = 'link' | 'no_existe' | 'sin_red' | 'mainnet';

/**
 * Lee la semilla del fragmento del link (#...) una sola vez y la saca de la barra de
 * direcciones: queda solo en memoria, no en capturas de pantalla ni en el historial visible.
 */
function readFragmentOnce(): Uint8Array | null {
  const hash = window.location.hash;
  if (hash.length <= 1) return null;
  history.replaceState(null, '', window.location.pathname + window.location.search);
  try {
    return decodeGiftFragment(hash);
  } catch {
    return null;
  }
}

export function ClaimPage({ id }: { id: string }) {
  const { t } = useI18n();
  const [entropy] = useState(readFragmentOnce);
  const [gift, setGift] = useState<GiftView | null>(null);
  const [network, setNetwork] = useState<Network | null>(null);
  const [error, setError] = useState<LoadError | null>(entropy === null ? 'link' : null);
  // Mientras se manda el regalo a su billetera, el atrás del sistema no cambia nada.
  const [sending, setSending] = useState(false);
  // Cada paso entra al historial (aj-033): el atrás del sistema vuelve un paso.
  const pasos = usePasosHistorial<Step>('reclamoPaso', ['regalo'], sending);
  // Con Bitín (guiado) o directo: solo presentación, en memoria; no toca ninguna validación.
  const [guiado, setGuiado] = useState(true);
  // «Ir directo» (15/12/2026): ya tiene billetera. Bitín acompaña hasta las palabras y después se
  // salta la pregunta de la billetera y va a la dirección, con Bitín oculto (se puede volver a ver).
  const [directo, setDirecto] = useState(false);
  // Eligió recibir en un exchange (15/12/2026): la dirección con la ayuda abierta y Bitín acorde.
  const [viaExchange, setViaExchange] = useState(false);
  // Hoy la comisión se lleva una parte grande del regalo: Bitín sugiere volver otro día (15/12/2026).
  const [cara, setCara] = useState(false);
  const steps = pasos.steps;
  const [destination, setDestination] = useState<Destination | null>(null);
  const [done, setDone] = useState<{ txid: string; modo: 'ahora' | 'esperar' } | null>(null);
  const [wrote, setWrote] = useState(false);
  const wallet = useRef<GiftWallet | null>(null);
  const step = steps[steps.length - 1] ?? 'regalo';
  // Quien regaló, con su sesión abierta: ve su franja y no lo que es de quien recibe (1/12/2026).
  const own = useOwnGift(id);
  const [resending, setResending] = useState<MadeGift | null>(null);
  const [recoverMaster, setRecoverMaster] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try {
      const g = await api.gift(id);
      try {
        setNetwork(getNetwork(g.red, { allowMainnet: ALLOW_MAINNET }));
      } catch {
        setError('mainnet');
        return;
      }
      // La tarjeta viene cifrada con este mismo link (08/11/2026): se abre acá. Si el link no la
      // abre, es otro link (o está mal copiado).
      if (g.tarjeta != null && entropy !== null) {
        try {
          setGift(await openGiftCard(g, entropy));
          countEvent('link_abierto', id);
        } catch {
          setError('link');
        }
        return;
      }
      setGift(g);
      countEvent('link_abierto', id);
    } catch (e) {
      setError(e instanceof ApiFailure && e.status === 404 ? 'no_existe' : 'sin_red');
    }
  };

  useEffect(() => {
    if (entropy !== null) void load();
    return () => wallet.current?.wipe();
  }, []);

  const go = pasos.go;
  // En el primer paso el atrás sale de la pantalla; después de «¡Listo!» no vuelve a los pasos.
  const back = steps.length > 1 && step !== 'listo' && !sending ? pasos.back : undefined;

  const checkWords = async (words: string[]): Promise<string | null> => {
    if (entropy === null || gift === null || network === null) return t('reclamo.linkRoto.titulo');
    try {
      const plain = openGiftWallet(entropy, words, gift.idioma, network);
      // Regalo con recupero avanzado: la misma clave, en la multifirma 1-de-2 que guarda el servidor.
      let w = plain;
      if (gift.testigo != null) {
        try {
          w = multisigGiftWallet(plain, Uint8Array.from(gift.testigo.match(/../g) ?? [], (h) => Number.parseInt(h, 16)));
        } catch {
          plain.wipe();
          return t('palabras.incorrectas');
        }
      }
      if (w.address !== gift.direccion) {
        w.wipe();
        return t('palabras.incorrectas');
      }
      wallet.current?.wipe();
      wallet.current = w;
      countEvent('palabras_ok', id);
      if (directo) {
        setViaExchange(false);
        setGuiado(false);
        go('direccion');
      } else {
        go('billetera');
      }
      return null;
    } catch (e) {
      return isCoreError(e, 'INVALID_WORD') ? t('palabras.fueraDeLista') : t('palabras.incorrectas');
    }
  };

  let body;
  if (error !== null) {
    const texts: Record<LoadError, [Key, Key | null]> = {
      link: ['reclamo.linkRoto.titulo', 'reclamo.linkRoto.texto'],
      no_existe: ['reclamo.noExiste.titulo', 'reclamo.noExiste.texto'],
      sin_red: ['reclamo.sinRed', null],
      mainnet: ['reclamo.mainnet', null],
    };
    const [title, text] = texts[error];
    body = (
      <div class="paso">
        <StepTitle>{t(title)}</StepTitle>
        {text !== null && <p class="texto-suave">{t(text)}</p>}
        {error === 'sin_red' && <Button onClick={() => void load()}>{t('reintentar')}</Button>}
      </div>
    );
  } else if (gift === null || network === null) {
    body = <p class="texto-suave cargando">{t('reclamo.cargando')}</p>;
  } else if (step === 'regalo' && resending !== null) {
    body = <ResendStep gift={resending} />;
  } else if (step === 'regalo' && recoverMaster !== null && own?.gift != null) {
    body = <RecuperarComun gift={own.gift} master={recoverMaster} network={network} nombre={gift.para} onDone={() => void load()} />;
  } else if (step === 'regalo') {
    body = (
      <>
        {own !== null && <FranjaRegalador own={own} gift={gift} network={network} onResend={setResending} onRecover={setRecoverMaster} />}
        <GiftCard
          gift={gift}
          giver={own !== null}
          frag={entropy === null ? null : encodeGiftFragment(entropy)}
          onReceive={(conBitin) => {
            setGuiado(true);
            setDirecto(!conBitin);
            go('palabras');
          }}
          onReload={() => void load()}
        />
      </>
    );
  } else if (step === 'palabras') {
    body = <WordsStep lang={gift.idioma} onSubmit={checkWords} />;
  } else if (step === 'billetera') {
    body = (
      <div class="paso">
        <StepTitle>{t('billetera.titulo')}</StepTitle>
        <Button
          kind="contorno"
          onClick={() => {
            setViaExchange(false);
            go('direccion');
          }}
        >
          {t('billetera.si')}
        </Button>
        <Button
          kind="contorno"
          onClick={() => {
            setViaExchange(true);
            go('direccion');
          }}
        >
          {t('billetera.exchange')}
        </Button>
        <Button
          kind="acento"
          onClick={() => {
            setViaExchange(false);
            go('guia');
          }}
        >
          {t('billetera.no')}
        </Button>
      </div>
    );
  } else if (step === 'guia') {
    body = (
      <div class="paso">
        <StepTitle>{t('guia.titulo')}</StepTitle>
        <p class="texto-suave">{t('guia.intro')}</p>
        {network.name !== 'mainnet' && <Notice>{t('guia.signet')}</Notice>}
        <GuiaPasos
          otras={
            /* Quien ya tiene billetera no necesita la guía: va directo a poner su dirección. */
            <button type="button" class="boton-texto guia-otras" onClick={() => go('direccion')}>
              {t('guia.otras')}
            </button>
          }
          ultimo={t('guia.paso8')}
        />
        <label class="casilla casilla-destacada">
          <input type="checkbox" checked={wrote} onChange={(e) => setWrote((e.currentTarget as HTMLInputElement).checked)} />
          {t('guia.anote')}
        </label>
        <Button disabled={!wrote} onClick={() => go('direccion')}>
          {t('guia.listo')}
        </Button>
      </div>
    );
  } else if (step === 'direccion') {
    body = (
      <AddressStep
        network={network}
        giftAddress={gift.direccion}
        ayudaExchange
        exchangeAbierto={viaExchange}
        onDone={(d) => {
          setDestination(d);
          go('confirmar');
        }}
      />
    );
  } else if (step === 'confirmar' && wallet.current !== null && destination !== null) {
    body = (
      <ConfirmStep
        gift={gift}
        network={network}
        wallet={wallet.current}
        destination={destination}
        onSending={setSending}
        onCara={setCara}
        onDone={(r) => {
          wallet.current?.wipe();
          wallet.current = null;
          setDone(r);
          countEvent('regalo_abierto', id);
          setSending(false);
          pasos.finish('listo');
        }}
      />
    );
  } else if (step === 'listo' && done !== null) {
    const url = explorerTxUrl(gift.red, done.txid);
    body = (
      <div class="paso">
        <StepTitle>{t('listo.titulo')}</StepTitle>
        <p>{t(done.modo === 'ahora' ? 'listo.ahora' : 'listo.esperar')}</p>
        {url !== null && done.modo === 'ahora' && (
          <a href={url} rel="noopener noreferrer" target="_blank">
            {t('listo.tx')}
          </a>
        )}
        {/* aj-006 (handoff 3/12): el agradecimiento arriba de atesorar, a la vista sin deslizar. */}
        <ThanksMessage de={gift.de} equivale={gift.equivale ?? null} />
        <AtesorarCorto id={gift.id} frag={entropy === null ? null : encodeGiftFragment(entropy)} guardar />
        <a class="boton boton-acento" href="/">
          {t('listo.cta')}
        </a>
      </div>
    );
  } else {
    body = <p class="texto-suave">{t('reclamo.cargando')}</p>;
  }

  // Bitín en cada paso de quien recibe; en la tarjeta va dentro (entre el regalo y los botones).
  let escena: BitinEscena | null = null;
  if (error === null && gift !== null && network !== null && own === null) {
    if (step === 'listo') escena = done === null ? null : done.modo === 'ahora' ? 'enviado' : 'programado';
    else if (step === 'direccion') escena = viaExchange ? 'exchange' : 'direccion';
    else if (step === 'confirmar' && wallet.current !== null && destination !== null) escena = cara ? 'cara' : 'confirmar';
    else if (step !== 'regalo' && (step !== 'confirmar' || (wallet.current !== null && destination !== null))) escena = step;
  }

  return (
    <Layout testnet={network === null ? !ALLOW_MAINNET : network.name !== 'mainnet'} onBack={back}>
      {escena !== null && (guiado ? <Bitin escena={escena} de={gift?.de ?? null} onOcultar={() => setGuiado(false)} /> : <BitinVolver onMostrar={() => setGuiado(true)} />)}
      {body}
    </Layout>
  );
}

function GiftCard({ gift, giver, frag, onReceive, onReload }: { gift: GiftView; giver: boolean; frag: string | null; onReceive: (conBitin: boolean) => void; onReload: () => void }) {
  const { t, lang } = useI18n();
  const sats = BigInt(gift.sats.confirmados) + BigInt(gift.sats.sinConfirmar);
  // Cuánto vale en plata, solo si quien regala eligió mostrarlo (25/10); si no, solo los sats.
  const showValue = gift.mostrarValor !== false;
  const before = showValue ? giftValueText(gift, lang) : null;
  const valueLine = showValue && sats > 0n ? todayText(gift, sats, before, lang, t) : null;
  const claimUrl = gift.reclamo !== null ? explorerTxUrl(gift.red, gift.reclamo.txid) : null;
  const stateText: Partial<Record<GiftView['estado'], Key>> = {
    esperando: 'reclamo.estado.esperando',
    en_la_red: 'reclamo.estado.en_la_red',
    reclamado: 'reclamo.estado.reclamado',
    recuperado: 'reclamo.estado.recuperado',
    retirado: 'reclamo.estado.retirado',
    reclamo_programado: 'reclamo.estado.reclamo_programado',
  };
  const notice = stateText[gift.estado];

  return (
    <div class="paso">
      <article class="tarjeta">
        <GiftCardArt occasion={gift.ocasion} estilo={gift.estilo} src={`/api/gifts/${gift.id}/imagen`} name={gift.para ?? undefined} class="tarjeta-imagen" />
        <div class="tarjeta-texto">
          <p class="kicker tarjeta-ocasion">{occasionLabel(gift.ocasion, lang, gift.ocasionLibre)}</p>
          <StepTitle>{gift.de ? t('reclamo.de', { de: gift.de }) : t('reclamo.anonimo')}</StepTitle>
          {gift.mensaje !== '' && <p class="texto-suave">{gift.mensaje}</p>}
          {before !== null && <p class="tarjeta-valor">{t('reclamo.valor', { valor: before })}</p>}
        </div>
      </article>
      <EquivaleBlock equivale={gift.equivale ?? null} de={gift.de} photo={gift.foto === true ? `/api/gifts/${gift.id}/foto` : null} />
      {/* Sin sats ni cuentas (Claudia, 25/10): lo que le llegó es lo que le llegó. En plata, solo si quien regala quiso. */}
      {valueLine !== null && (
        <div class="caja monto">
          <span class="texto-suave">{valueLine}</span>
        </div>
      )}
      {notice !== undefined && <Notice kind={gift.estado === 'reclamado' ? 'ok' : 'info'}>{t(notice)}</Notice>}
      {claimUrl !== null && gift.estado === 'reclamado' && (
        <a href={claimUrl} rel="noopener noreferrer" target="_blank">
          {t('listo.tx')}
        </a>
      )}
      {openedByRecipient(gift) && !giver && (
        <>
          {/* aj-006: también al volver al link de un regalo ya recibido. */}
          <ThanksMessage de={gift.de} equivale={gift.equivale ?? null} />
          <AtesorarCorto id={gift.id} frag={frag} />
        </>
      )}
      {gift.estado === 'activo' && !giver && (
        <>
          {/* Bitín da la bienvenida y pregunta: con su ayuda, o directo para quien ya sabe. */}
          <Bitin escena="bienvenida" de={gift.de} />
          <Button onClick={() => onReceive(true)}>{t('reclamo.cta')}</Button>
          <Button kind="contorno" onClick={() => onReceive(false)}>
            {t('bitin.directo')}
          </Button>
        </>
      )}
      {gift.estado === 'activo' && giver && <Button onClick={() => onReceive(true)}>{t('reclamo.cta')}</Button>}
      {(gift.estado === 'esperando' || gift.estado === 'en_la_red' || gift.estado === 'reclamo_programado') && (
        <Button kind="contorno" onClick={onReload}>
          {t('reclamo.actualizar')}
        </Button>
      )}
    </div>
  );
}

/**
 * «Valía… Hoy vale…» en la misma moneda del regalo (handoff 25/10/2026): nunca compara monedas
 * distintas. En sats no hay «valía»: el número no cambia, solo su valor en dólares (28/10).
 */
function todayText(gift: GiftView, sats: bigint, before: string | null, lang: UiLang, t: ReturnType<typeof useI18n>['t']): string | null {
  const value = gift.valorHoy;
  // API anterior, sin valorHoy: en dólares, como antes.
  if (value === undefined) {
    if (gift.usdPorBtcHoy === null) return null;
    const now = formatUsd(satsToUsd(sats, gift.usdPorBtcHoy), lang);
    return before !== null ? t('reclamo.valia', { antes: before, hoy: now }) : t('reclamo.vale', { hoy: now });
  }
  if (gift.original?.moneda === 'SAT') {
    const amount = formatSats(sats, lang);
    return value === null ? t('reclamo.satsSolo', { sats: amount }) : t('reclamo.sats', { sats: amount, usd: formatUsd(value.monto, lang) });
  }
  if (value === null) return null;
  const now = value.moneda === 'ARS' ? formatWhole(value.monto, 'ARS', lang) : formatUsd(value.monto, lang);
  return before !== null && gift.original?.moneda === value.moneda ? t('reclamo.valia', { antes: before, hoy: now }) : t('reclamo.vale', { hoy: now });
}

/**
 * Mensaje de agradecimiento para copiar (handoff 2026-11-29, «botón copiar mensaje de
 * agradecimiento»). Se arma y se copia en el navegador: el servidor no lo recibe ni sabe a quién
 * se manda. Queda editable para que la persona lo cambie antes de copiarlo. El
 * caso con descripción usa la redacción B de la responsable (29/11).
 */
function ThanksMessage({ de, equivale }: { readonly de: string | null; readonly equivale: Equivale | null }) {
  const { t, lang } = useI18n();
  const name = de?.trim() ?? '';
  const initial = (): string => {
    if (equivale === null) return name === '' ? t('listo.gracias.mensaje') : t('listo.gracias.mensajeDe', { de: name });
    const objeto = ofTheObject(lang, equivale);
    return name === '' ? t('listo.gracias.equivaleSinNombre', { objeto }) : t('listo.gracias.equivale', { de: name, objeto });
  };
  const [text, setText] = useState(initial);
  const [copied, setCopied] = useState(false);
  return (
    <div class="caja agradecer">
      <strong>{t('listo.gracias.titulo')}</strong>
      <p>{t('listo.gracias.texto')}</p>
      <textarea
        rows={3}
        value={text}
        aria-label={t('listo.gracias.titulo')}
        onInput={(e) => {
          setText((e.target as HTMLTextAreaElement).value);
          setCopied(false);
        }}
      />
      <Button
        kind="contorno"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
          } catch {
            // El texto queda a la vista para copiarlo a mano.
          }
        }}
      >
        {t(copied ? 'listo.gracias.copiado' : 'listo.gracias.copiar')}
      </Button>
    </div>
  );
}
