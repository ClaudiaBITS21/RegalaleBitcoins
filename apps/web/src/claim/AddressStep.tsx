import { type Destination, isCoreError, type Network, parseDestination } from '@regalale/core';
import { useState } from 'preact/hooks';
import type { Key } from '../i18n/index.ts';
import { Button, Notice, StepTitle, useI18n } from '../ui.tsx';

function check(input: string, network: Network, giftAddress: string): { destination: Destination | null; error: Key | null } {
  if (input.trim() === '') return { destination: null, error: null };
  try {
    const destination = parseDestination(input, network);
    if (destination.address === giftAddress) return { destination: null, error: 'direccion.delRegalo' };
    return { destination, error: null };
  } catch (error) {
    if (isCoreError(error, 'WRONG_NETWORK')) return { destination: null, error: 'direccion.otraRed' };
    if (isCoreError(error, 'UNSUPPORTED_ADDRESS')) return { destination: null, error: 'direccion.noSoportada' };
    return { destination: null, error: 'direccion.invalida' };
  }
}

/**
 * La dirección resaltada en tres tramos, inicio, medio y final (aj-015, 4/12/2026): lo que hay que
 * comparar con la billetera, contra el malware que cambia lo copiado. El resto, atenuado.
 */
export function AddressTramos({ address }: { readonly address: string }) {
  const n = 6;
  if (address.length < n * 3 + 2) return <span>{address}</span>;
  const mid = Math.floor((address.length - n) / 2);
  const parts: Array<[string, boolean]> = [
    [address.slice(0, n), true],
    [address.slice(n, mid), false],
    [address.slice(mid, mid + n), true],
    [address.slice(mid + n, -n), false],
    [address.slice(-n), true],
  ];
  return (
    <>
      {parts.map(([s, strong], i) =>
        strong ? (
          <strong key={i} class="tramo">
            {s}
          </strong>
        ) : (
          <span key={i} class="tramo-resto">
            {s}
          </span>
        ),
      )}
    </>
  );
}

/**
 * La dirección del que recibe (o, en un recupero, la de quien regaló). Se valida y se pide
 * comparar tres tramos con la billetera (protección contra malware que cambia lo copiado).
 */
export function AddressStep({
  network,
  giftAddress,
  onDone,
  titulo,
  intro,
  etiqueta,
  ayudaExchange = false,
  exchangeAbierto = false,
}: {
  network: Network;
  giftAddress: string;
  onDone: (d: Destination) => void;
  readonly titulo?: string;
  readonly intro?: string;
  readonly etiqueta?: string;
  /** Quien recibe: cómo sacar la dirección de un exchange, sin nombrar ninguno (15/12/2026). */
  readonly ayudaExchange?: boolean;
  /** Si dijo que usa un exchange, la ayuda ya viene abierta. */
  readonly exchangeAbierto?: boolean;
}) {
  const { t } = useI18n();
  const [input, setInput] = useState('');
  const [blurred, setBlurred] = useState(false);
  const [matches, setMatches] = useState(false);
  const { destination, error } = check(input, network, giftAddress);
  const canPaste = typeof navigator.clipboard?.readText === 'function';

  const change = (value: string) => {
    setInput(value);
    setMatches(false);
  };

  const paste = async () => {
    try {
      change(await navigator.clipboard.readText());
      setBlurred(true);
    } catch {
      // Sin permiso para leer el portapapeles: se pega a mano.
    }
  };

  const address = destination?.address ?? '';
  return (
    <div class="paso">
      <StepTitle>{titulo ?? t('direccion.titulo')}</StepTitle>
      {intro !== undefined && <p class="texto-suave">{intro}</p>}
      {ayudaExchange && (
        <details class="caja ayuda-exchange" open={exchangeAbierto}>
          <summary>{t('direccion.exchange.titulo')}</summary>
          <ol>
            <li>{t('direccion.exchange.1')}</li>
            <li>
              <strong>{t('direccion.exchange.2')}</strong>
            </li>
            <li>{t('direccion.exchange.3')}</li>
            <li>{t('direccion.exchange.4')}</li>
          </ol>
        </details>
      )}
      <label class="campo">
        <span>{etiqueta ?? t('direccion.etiqueta')}</span>
        <div class="campo-con-boton">
          <input
            type="text"
            class="mono"
            value={input}
            placeholder={network.btc.bech32 + '1q…'}
            autocomplete="off"
            autocapitalize="none"
            autocorrect="off"
            spellcheck={false}
            aria-invalid={error !== null && blurred}
            onInput={(e) => change((e.currentTarget as HTMLInputElement).value)}
            onBlur={() => setBlurred(true)}
          />
          {canPaste && (
            <button type="button" class="boton-chico" onClick={paste}>
              {t('direccion.pegar')}
            </button>
          )}
        </div>
      </label>
      {error !== null && (blurred || input.length > 20) && <Notice kind="error">{t(error)}</Notice>}
      {destination !== null && (
        <>
          <div class="caja">
            <p>{t('direccion.tramos')}</p>
            <p class="mono direccion-completa direccion-tramos">
              <AddressTramos address={address} />
            </p>
          </div>
          <label class="casilla">
            <input type="checkbox" checked={matches} onChange={(e) => setMatches((e.currentTarget as HTMLInputElement).checked)} />
            {t('direccion.coincide')}
          </label>
        </>
      )}
      <Button disabled={destination === null || !matches} onClick={() => destination !== null && onDone(destination)}>
        {t('seguir')}
      </Button>
    </div>
  );
}
