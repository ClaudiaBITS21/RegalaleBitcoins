import { deriveGift, encodeGiftFragment, masterRootFromMnemonic, type Network } from '@regalale/core';
import { useEffect, useState } from 'preact/hooks';
import { accessErrorKey, type AccountGift, accountApi, signIn } from '../account.ts';
import type { GiftView } from '../api.ts';
import type { MadeGift } from '../give/GivePage.tsx';
import { SendStep } from '../give/SendStep.tsx';
import type { Key } from '../i18n/index.ts';
import { isRememberedMine } from '../misRegalos.ts';
import { useSignedIn } from '../sesion.ts';
import { Button, Notice, useI18n } from '../ui.tsx';
import { type Momento, momentOf } from './abierto.ts';

// Franja para quien regaló, en el mismo link del regalo (handoff 1/12/2026, punto 7). Se reconoce
// por la sesión, no por el link (lo tienen los dos), y lo comprueba el navegador: el regalo está
// entre los de la cuenta abierta, o en la lista local que arma el panel con los ya desvinculados.
// La franja no da poderes: recuperar o editar sigue siendo desde el panel, con la passkey.

export interface Own {
  /** El regalo en la cuenta (null si ya se desvinculó: entonces no se puede volver a mandar desde acá). */
  readonly gift: AccountGift | null;
  readonly credenciales: readonly string[];
}

/** null mientras no se sabe o si no es de quien tiene la sesión abierta. */
export function useOwnGift(id: string): Own | null {
  const signedIn = useSignedIn();
  const [own, setOwn] = useState<Own | null>(null);
  useEffect(() => {
    if (!signedIn) {
      setOwn(null);
      return;
    }
    let alive = true;
    accountApi.me().then(
      (me) => {
        if (!alive) return;
        const g = me.regalos.find((r) => r.id === id) ?? null;
        setOwn(g !== null || isRememberedMine(id) ? { gift: g, credenciales: me.credenciales.map((c) => c.id) } : null);
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [id, signedIn]);
  return own;
}


const TEXTO: Record<Momento, Key> = {
  sinAbrir: 'franja.regalador.sinAbrir',
  abierto: 'franja.regalador.abierto',
  recuperado: 'franja.regalador.recuperado',
};

export function FranjaRegalador({ own, gift, network, onResend, onRecover }: { readonly own: Own; readonly gift: GiftView; readonly network: Network; readonly onResend: (g: MadeGift) => void; readonly onRecover: (master: string) => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Key | null>(null);
  const momento = momentOf(gift);
  const g = own.gift;
  const canResend = momento === 'sinAbrir' && g !== null && g.indice !== null && g.direccion !== undefined;
  // aj-015: con fondos y sin abrir, un regalo común se puede recuperar desde acá (misma pantalla que el panel).
  const canRecover = canResend && gift.estado === 'activo' && (g?.rutaRecupero ?? null) === null;

  const recover = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await signIn(own.credenciales);
      if (res.master === null) setError('panel.sinBoveda');
      else onRecover(res.master);
    } catch (e) {
      setError(accessErrorKey(e));
    } finally {
      setBusy(false);
    }
  };

  // «Volver a mandarlo»: el paso de compartir de siempre. Las palabras salen de la clave maestra,
  // así que pide la passkey; nada de esto viaja al servidor.
  const resend = async () => {
    if (g === null || g.indice === null) return;
    setBusy(true);
    setError(null);
    try {
      const res = await signIn(own.credenciales);
      if (res.master === null) {
        setError('panel.sinBoveda');
        return;
      }
      const derived = deriveGift(masterRootFromMnemonic(res.master), g.indice, g.idioma, network);
      if (derived.address !== g.direccion) {
        setError('panel.sinBoveda');
        return;
      }
      onResend({
        id: g.id,
        index: g.indice,
        address: derived.address,
        link: `${window.location.origin}/r/${g.id}#${encodeGiftFragment(derived.entropy)}`,
        words: derived.passphraseWords,
        lang: g.idioma,
        to: gift.para ?? '',
        sats: BigInt(gift.sats.confirmados) + BigInt(gift.sats.sinConfirmar),
        occasion: gift.ocasion,
        occasionFree: gift.ocasionLibre ?? '',
        recovery: null,
      });
    } catch (e) {
      setError(accessErrorKey(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="caja franja-regalador" role="note">
      <strong>{t(TEXTO[momento])}</strong>
      <div class="franja-regalador-botones">
        {canResend && (
          <Button kind="acento" disabled={busy} onClick={() => void resend()}>
            {t('franja.regalador.mandar')}
          </Button>
        )}
        {canRecover && (
          <Button kind="contorno" disabled={busy} onClick={() => void recover()}>
            {t('franja.regalador.recuperar')}
          </Button>
        )}
        <a class="boton boton-contorno" href="/panel">
          {t('franja.regalador.panel')}
        </a>
        {momento === 'abierto' && (
          <a class="boton boton-contorno" href="/regalar">
            {t('franja.regalador.regalar')}
          </a>
        )}
      </div>
      {error !== null && <Notice kind="error">{t(error)}</Notice>}
    </div>
  );
}

/** El paso de compartir, otra vez, sin el techo del regalo (ya está pagado). */
export function ResendStep({ gift }: { readonly gift: MadeGift }) {
  return <SendStep gift={gift} ceilingUsd={Number.POSITIVE_INFINITY} onAnother={() => window.location.assign('/regalar')} />;
}
