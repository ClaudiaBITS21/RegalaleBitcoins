import { type Destination, type GiftWallet, isCoreError, type Network, planSweep, signSweep, type SweepPlan } from '@regalale/core';
import { useEffect, useState } from 'preact/hooks';
import { ApiFailure, api, type GiftView } from '../api.ts';
import { formatSats, formatUsd, satsToUsd } from '../format.ts';
import type { Key } from '../i18n/index.ts';
import { Button, Notice, StepTitle, useI18n } from '../ui.tsx';

type Mode = 'ahora' | 'esperar';
type Plans = { ahora: SweepPlan | null; esperar: SweepPlan | null };

const FEE_WARNING_USD = 1;
/**
 * Tope propio de tasa (sat/vB): no se confía a ciegas en lo que informa el servidor. Por encima
 * de esto, la transacción sale igual pero más lenta.
 */
export const CLIENT_MAX_FEE_RATE = 500;
/** Si la comisión se lleva más que esta parte del regalo, se pide una confirmación aparte. */
const FEE_SHARE_CONFIRM = 0.1;
/**
 * Desde esta parte del regalo, Bitín avisa que hoy la red está cara y sugiere volver otro día
 * (Rodolfo, 15/12: a quien recibe ya no se le ofrece dejarlo esperando, porque no podemos avisarle).
 */
export const FEE_SHARE_CARA = 0.05;

/** Arma el plan o null si a esa tasa no queda nada para enviar (polvo). */
function tryPlan(make: (rate: number) => SweepPlan, rate: number): SweepPlan | null {
  try {
    return make(Math.min(rate, CLIENT_MAX_FEE_RATE));
  } catch (e) {
    if (isCoreError(e, 'AMOUNT_BELOW_DUST')) return null;
    throw e;
  }
}

/** La comisión se lleva una parte grande del regalo. */
const expensive = (p: SweepPlan): boolean => Number(p.fee) > Number(p.total) * FEE_SHARE_CONFIRM;

export function ConfirmStep({
  gift,
  network,
  wallet,
  destination,
  onDone,
  onSending,
  recupero,
  onCara,
}: {
  gift: GiftView;
  network: Network;
  wallet: GiftWallet;
  destination: Destination;
  onDone: (result: { txid: string; modo: Mode }) => void;
  /** Avisa cuándo empieza y termina el envío (aj-033: mientras tanto el atrás no cambia nada). */
  readonly onSending?: (sending: boolean) => void;
  /** aj-015: quien regaló lo recupera (con la llave si el regalo ya no está en su cuenta). */
  readonly recupero?: { readonly llave?: string };
  /** Avisa si hoy la comisión se lleva una parte grande del regalo (para que Bitín lo diga). */
  readonly onCara?: (cara: boolean) => void;
}) {
  const { t, lang } = useI18n();
  const [plans, setPlans] = useState<Plans | null>(null);
  const [error, setError] = useState<Key | null>(null);
  const [mode, setMode] = useState<Mode>('ahora');
  const [sending, setSendingState] = useState(false);
  const setSending = (b: boolean) => {
    setSendingState(b);
    onSending?.(b);
  };
  const [feeAccepted, setFeeAccepted] = useState(false);

  const load = async () => {
    setPlans(null);
    setError(null);
    try {
      const [utxos, fees] = await Promise.all([api.utxos(gift.id), api.fees()]);
      const plan = (feeRate: number) =>
        planSweep({ network, utxos, giftScript: wallet.script, destination, feeRate, ...(wallet.witnessScript === undefined ? {} : { witnessScript: wallet.witnessScript }) });
      // "Ahora" y "esperar" se arman por separado: si a la tasa rápida no alcanza, igual se puede
      // dejar programado a la económica o, como último recurso, a la mínima.
      const ahora = tryPlan(plan, fees.halfHour);
      // A quien recibe no se le ofrece esperar (15/12): no podemos avisarle cuando sale. Si hoy está
      // cara, Bitín le sugiere volver otro día. El recupero de quien regaló sigue igual.
      const conEspera = recupero !== undefined;
      let esperar = !conEspera ? null : fees.economy < fees.halfHour || ahora === null ? tryPlan(plan, fees.economy) : null;
      if (conEspera && ahora === null && esperar === null && fees.minimum < fees.economy) esperar = tryPlan(plan, fees.minimum);
      if (ahora === null && esperar === null) {
        setError('confirmar.polvo');
        return;
      }
      setMode(ahora === null ? 'esperar' : 'ahora');
      setFeeAccepted(false);
      setPlans({ ahora, esperar });
      onCara?.(ahora !== null && Number(ahora.fee) > Number(ahora.total) * FEE_SHARE_CARA);
    } catch (e) {
      if (e instanceof ApiFailure && (e.status === 0 || e.status >= 500)) setError('reclamo.sinRed');
      else setError('confirmar.error');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const send = async () => {
    const plan = mode === 'esperar' ? plans?.esperar : plans?.ahora;
    if (plan === null || plan === undefined || sending || (expensive(plan) && !feeAccepted)) return;
    setSending(true);
    setError(null);
    try {
      const signed = signSweep(plan, wallet);
      const result = await api.claim(gift.id, signed.hex, mode, recupero);
      onDone({ txid: result.txid, modo: mode });
    } catch (e) {
      setSending(false);
      if (e instanceof ApiFailure && e.code === 'fondos_cambiaron') {
        setError('confirmar.cambio');
        void load();
      } else if (e instanceof ApiFailure && (e.status === 0 || e.status >= 500)) {
        setError('reclamo.sinRed');
      } else {
        setError('confirmar.error');
      }
    }
  };

  // Sin el valor en plata si quien regala no lo quiso mostrar (25/10).
  // En un recupero lo ve quien regaló: siempre cuánto vuelve (en plata si hay cotización; si no, en sats).
  const usd = gift.mostrarValor === false && recupero === undefined ? null : gift.usdPorBtcHoy;
  // Sin sats (25/10): en plata si se puede mostrar; si no, ningún monto (lo que le llega es lo que le llega).
  const inMoney = (sats: bigint) => (usd === null ? formatSats(sats, lang) : `≈ ${formatUsd(satsToUsd(sats, usd), lang)}`);
  const selected = mode === 'esperar' ? plans?.esperar : plans?.ahora;
  const choices = (['ahora', 'esperar'] as const).filter((m) => plans?.[m] != null);

  return (
    <div class="paso">
      {recupero === undefined && <StepTitle>{t('confirmar.titulo')}</StepTitle>}
      {plans === null && error === null && <p class="texto-suave">{t('confirmar.calculando')}</p>}
      {selected !== undefined && selected !== null && (
        <>
          {(usd !== null || recupero !== undefined) && (
            <div class="caja montos">
              {recupero === undefined ? (
                <>
                  <p>{t('confirmar.recibis', { monto: inMoney(selected.amount) })}</p>
                  <p>{t('confirmar.comision', { comision: inMoney(selected.fee) })}</p>
                </>
              ) : (
                <p>{t('recuperar.vuelven', { monto: inMoney(selected.amount), comision: inMoney(selected.fee) })}</p>
              )}
            </div>
          )}
          {/* aj-005 (handoff 3/12): sin montos, pero que se sepa que la red cobra una comisión. */}
          {usd === null && recupero === undefined && <p class="texto-suave">{t(Number(selected.fee) > Number(selected.total) * FEE_SHARE_CARA ? 'confirmar.comisionSinMontoCara' : 'confirmar.comisionSinMonto')}</p>}
          {usd !== null && satsToUsd(selected.fee, usd) > FEE_WARNING_USD && <Notice>{t('confirmar.comisionAlta')}</Notice>}
          {choices.length > 1 && (
            <div class="opciones" role="radiogroup" aria-label={t('confirmar.titulo')}>
              {choices.map((m) => (
                <button type="button" role="radio" aria-checked={mode === m} class={`opcion ${mode === m ? 'elegida' : ''}`} key={m} onClick={() => setMode(m)}>
                  {t(m === 'ahora' ? 'confirmar.ahora' : 'confirmar.esperar')}
                </button>
              ))}
            </div>
          )}
          {choices.length === 1 && mode === 'esperar' && <Notice>{t('confirmar.soloEsperar')}</Notice>}
          {expensive(selected) && (
            <label class="casilla">
              <input type="checkbox" checked={feeAccepted} onChange={(e) => setFeeAccepted((e.currentTarget as HTMLInputElement).checked)} />
              <span>{t('confirmar.aceptoComision', { parte: new Intl.NumberFormat(lang, { style: 'percent' }).format(Number(selected.fee) / Number(selected.total)) })}</span>
            </label>
          )}
        </>
      )}
      {error !== null && <Notice kind="error">{t(error)}</Notice>}
      {error !== null && plans === null && (
        <Button kind="contorno" onClick={() => void load()}>
          {t('reintentar')}
        </Button>
      )}
      {sending && <p class="texto-suave">{t('confirmar.enviando')}</p>}
      <Button disabled={selected == null || sending || (expensive(selected) && !feeAccepted)} onClick={() => void send()}>
        {t(recupero === undefined ? 'confirmar.cta' : 'recuperar.cta')}
      </Button>
    </div>
  );
}
