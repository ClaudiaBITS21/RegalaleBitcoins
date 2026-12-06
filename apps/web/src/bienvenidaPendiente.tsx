import { useState } from 'preact/hooks';
import { accountApi } from './account.ts';
import { Button, Notice, useI18n } from './ui.tsx';

// aj-016 (handoff 4/12/2026): la segunda cuenta creada desde un mismo navegador recibe los regalos
// gratis al confirmar su mail. Mientras tanto, este aviso y el link de nuevo (el mismo link de
// acceso: al abrirlo, el mail queda confirmado y llegan los regalos).
export function BienvenidaPendiente({ email }: { readonly email: string }) {
  const { t } = useI18n();
  const [state, setState] = useState<'listo' | 'enviando' | 'enviado' | 'error'>('listo');
  return (
    <div class="caja bienvenida-pendiente">
      <p>{t('bienvenida.pendiente', { email })}</p>
      {state === 'enviado' ? (
        <Notice kind="ok">{t('bienvenida.reenviado')}</Notice>
      ) : (
        <Button
          kind="contorno"
          disabled={state === 'enviando'}
          onClick={async () => {
            setState('enviando');
            try {
              await accountApi.sendLink(email);
              setState('enviado');
            } catch {
              setState('error');
            }
          }}
        >
          {t('bienvenida.reenviar')}
        </Button>
      )}
      {state === 'error' && <Notice kind="error">{t('guardar.errorServidor')}</Notice>}
    </div>
  );
}
