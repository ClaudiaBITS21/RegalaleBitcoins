import { deriveGiftSecrets, type Destination, type GiftWallet, masterRootFromMnemonic, type Network, openGiftWallet } from '@regalale/core';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { AccountGift } from '../account.ts';
import { api, type GiftView } from '../api.ts';
import { AddressStep } from '../claim/AddressStep.tsx';
import { ConfirmStep } from '../claim/ConfirmStep.tsx';
import { Notice, useI18n } from '../ui.tsx';

// aj-015 (handoff 4/12/2026): recuperar un regalo común que nadie abrió. Quien regaló vuelve a
// armar la billetera del regalo desde su clave maestra, firma acá el barrido a una dirección nueva
// que escribe (nunca a la de origen) y el servidor solo lo difunde. Una sola salida, como el
// reclamo (docs/operacion.md, regla 3). Quien iba a recibirlo no recibe ningún aviso.

export function RecuperarComun({ gift, master, network, nombre, onDone }: { readonly gift: AccountGift; readonly master: string; readonly network: Network; readonly nombre: string | null; readonly onDone: () => void }) {
  const { t } = useI18n();
  const [view, setView] = useState<GiftView | null>(null);
  const [failed, setFailed] = useState(false);
  const [destination, setDestination] = useState<Destination | null>(null);
  const [done, setDone] = useState(false);
  const wallet = useRef<GiftWallet | null>(null);

  useEffect(() => {
    if (gift.indice === null) return;
    const s = deriveGiftSecrets(masterRootFromMnemonic(master), gift.indice, gift.idioma);
    const w = openGiftWallet(s.entropy, s.passphraseWords, gift.idioma, network);
    // Si la billetera armada no es la del regalo, no se sigue.
    if (gift.direccion !== undefined && w.address !== gift.direccion) {
      w.wipe();
      setFailed(true);
      return;
    }
    wallet.current = w;
    api.gift(gift.id).then(setView, () => setFailed(true));
    return () => {
      wallet.current?.wipe();
      wallet.current = null;
    };
  }, [gift.id]);

  if (failed) return <Notice kind="error">{t('confirmar.error')}</Notice>;
  if (done) return <Notice kind="ok">{t('recuperar.listo')}</Notice>;
  if (view === null || wallet.current === null) return <p class="texto-suave">{t('reclamo.cargando')}</p>;
  const name = (nombre ?? '').trim();
  if (destination === null) {
    return (
      <div class="regalo-secretos recuperar-comun">
        <AddressStep
          network={network}
          giftAddress={view.direccion}
          titulo={name === '' ? t('recuperar.tituloSinNombre') : t('recuperar.titulo', { nombre: name })}
          intro={name === '' ? t('recuperar.textoSinNombre') : t('recuperar.texto', { nombre: name })}
          etiqueta={t('recuperar.etiqueta')}
          onDone={setDestination}
        />
      </div>
    );
  }
  return (
    <div class="regalo-secretos recuperar-comun">
      <ConfirmStep
        gift={view}
        network={network}
        wallet={wallet.current}
        destination={destination}
        recupero={gift.llave === undefined ? {} : { llave: gift.llave }}
        onDone={() => {
          wallet.current?.wipe();
          wallet.current = null;
          setDone(true);
          onDone();
        }}
      />
    </div>
  );
}
