import { useEffect, useState } from 'preact/hooks';
import { signIn } from '../account.ts';
import { ApiFailure, api } from '../api.ts';
import { ALLOW_MAINNET } from '../config.ts';
import { Button, Layout, Notice, StepTitle } from '../ui.tsx';

// Pantalla de consentimiento del conector de In House (handoff 6/12/2026): cuando alguien agrega
// el conector en Claude, la API valida el pedido y manda acá. Solo un admin con sesión de passkey
// lo aprueba; aprobar o rechazar vuelve a Claude. Es una herramienta interna: solo en castellano.

type Pedido = { cliente: string; destino: string; conPasskey: boolean };

export function ConectorAutorizarPage() {
  const id = new URLSearchParams(window.location.search).get('pedido') ?? '';
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const cargar = () =>
    api
      .connectorRequest(id)
      .then((p) => {
        setPedido(p);
        setError(null);
      })
      .catch((e: unknown) => {
        const code = e instanceof ApiFailure ? e.code : '';
        setError(
          code === 'sesion_requerida'
            ? 'sesion'
            : code === 'solo_admin'
              ? 'Solo un admin de Regalale Bitcoin puede conectar esta cuenta.'
              : code === 'pedido_vencido'
                ? 'Este pedido venció o ya se usó. Volvé a Claude y tocá «Conectar» de nuevo.'
                : 'No se pudo cargar el pedido.',
        );
      });
  useEffect(() => {
    // Sin pedido no hay nada que aprobar: /admin/conector lleva al bloque del admin (14/12/2026).
    if (id === '') {
      window.location.replace('/admin#conector');
      return;
    }
    document.title = 'Conectar con Claude · Regalale Bitcoin';
    void cargar();
  }, []);

  const entrar = async () => {
    setBusy(true);
    try {
      await signIn();
      await cargar();
    } catch {
      setError('No se pudo entrar con la passkey.');
    } finally {
      setBusy(false);
    }
  };

  const decidir = async (aprobar: boolean) => {
    setBusy(true);
    try {
      const r = await api.connectorDecide(id, aprobar);
      window.location.href = r.redirect;
    } catch (e) {
      const code = e instanceof ApiFailure ? e.code : '';
      setError(code === 'passkey_requerida' ? 'Para aprobar hace falta entrar con tu passkey.' : code === 'pedido_vencido' ? 'Este pedido venció o ya se usó. Volvé a Claude y tocá «Conectar» de nuevo.' : 'No se pudo completar.');
      setBusy(false);
    }
  };

  return (
    <Layout testnet={!ALLOW_MAINNET}>
      <div class="paso conector-autorizar">
        <StepTitle>Conectar el conector de cupones</StepTitle>
        {error === 'sesion' ? (
          <>
            <p>Entrá con tu passkey de admin para seguir.</p>
            <Button disabled={busy} onClick={() => void entrar()}>
              Entrar con passkey
            </Button>
          </>
        ) : error !== null ? (
          <Notice kind="error">{error}</Notice>
        ) : pedido === null ? (
          <p class="texto-suave cargando">Cargando…</p>
        ) : (
          <>
            <p>
              <strong>{pedido.cliente === '' ? 'Una aplicación' : pedido.cliente}</strong> pide acceso a los cupones de Regalale Bitcoin, y vuelve a <strong>{pedido.destino}</strong>.
            </p>
            <div class="caja">
              <p>Si aprobás, va a poder <strong>crear, consultar y pausar cupones, dentro de los topes</strong> que fijás en el admin.</p>
              <p class="texto-suave">
                Solo ve y toca los cupones que cree por esta vía, con totales de uso: nada de cuentas, mails, precios, cobro ni del resto del admin. Lo podés revocar cuando quieras en Admin, «Conector In House».
              </p>
            </div>
            {!pedido.conPasskey && (
              <>
                <Notice kind="info">Entraste con un link por mail. Para aprobar, entrá con tu passkey.</Notice>
                <Button disabled={busy} onClick={() => void entrar()}>
                  Entrar con passkey
                </Button>
              </>
            )}
            {pedido.conPasskey && (
              <Button disabled={busy} onClick={() => void decidir(true)}>
                Aprobar
              </Button>
            )}
            <Button kind="contorno" disabled={busy} onClick={() => void decidir(false)}>
              Rechazar
            </Button>
          </>
        )}
      </div>
    </Layout>
  );
}
