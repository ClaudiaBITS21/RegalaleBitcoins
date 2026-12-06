import { useEffect, useState } from 'preact/hooks';
import { signIn } from '../account.ts';
import { type AdminConnector, ApiFailure, type ConnectorLimits, api } from '../api.ts';
import { Button, Notice, useI18n } from '../ui.tsx';
import { errorText } from './AdminCobro.tsx';
import { nombrePlan } from './CuponesPage.tsx';

// Conector de In House en el admin (handoff 6/12/2026): los topes de los cupones que crea el
// conector y las conexiones autorizadas, con quién, cuándo y último uso, y el botón para revocar.
// Cambiar topes y revocar piden passkey y quedan en el registro del admin.

async function conPasskey<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (!(e instanceof ApiFailure && e.code === 'passkey_requerida')) throw e;
    await signIn();
    return fn();
  }
}

const CAMPOS: ReadonlyArray<{ k: Exclude<keyof ConnectorLimits, 'productos'>; texto: string; ayuda: string }> = [
  { k: 'descuento', texto: 'Descuento máximo (%)', ayuda: 'De 1 a 100.' },
  { k: 'regalos', texto: 'Regalos extra por persona', ayuda: '0 = sin regalos.' },
  { k: 'listas', texto: 'Listas extra por persona', ayuda: '0 = sin listas.' },
  { k: 'dias', texto: 'Vigencia máxima (días)', ayuda: 'Desde la fecha de inicio. «Hasta» es obligatorio.' },
  { k: 'porDia', texto: 'Cupones por día', ayuda: 'Día de Buenos Aires. 0 frena al conector.' },
  { k: 'usos100', texto: 'Usos por cupón con 100 %', ayuda: 'Personas que pueden usar un cupón gratis.' },
  { k: 'usos', texto: 'Usos por cupón con menos de 100 %', ayuda: 'Personas que pueden usar un cupón con descuento parcial.' },
];

export function AdminConectorPanel() {
  const { lang } = useI18n();
  const [data, setData] = useState<AdminConnector | null>(null);
  const [topes, setTopes] = useState<ConnectorLimits | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cargar = () =>
    api
      .adminConnector()
      .then((d) => {
        setData(d);
        setTopes(d.topes);
      })
      .catch((e: unknown) => setError(errorText(e)));
  useEffect(() => {
    void cargar();
  }, []);

  const guardar = async () => {
    if (topes === null) return;
    setBusy(true);
    setError(null);
    try {
      await conPasskey(() => api.adminConnectorLimits(topes));
      setAviso('Topes guardados.');
      await cargar();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const revocar = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      await conPasskey(() => api.adminConnectorRevoke(id));
      setAviso('Conexión revocada: deja de poder usar el conector en el acto.');
      await cargar();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const fecha = (iso: string | null) => (iso === null ? '—' : new Date(iso).toLocaleString(lang));

  return (
    <section class="admin-bloque">
      <div class="admin-cabecera-seccion">
        <h2>Conector In House</h2>
      </div>
      <p class="texto-suave">
        Cada admin lo agrega en Claude como conector con esta URL: <code>{data?.url ?? '…'}</code>. Al conectarlo, Claude abre una pantalla de este sitio donde un admin con passkey lo aprueba. Solo
        crea, consulta y pausa cupones de descuento, dentro de estos topes.
      </p>
      {error !== null && <Notice kind="error">{error}</Notice>}
      {aviso !== null && <Notice kind="ok">{aviso}</Notice>}
      {data === null || topes === null ? (
        error === null && <p class="texto-suave cargando">Cargando…</p>
      ) : (
        <>
          <h3>
            Topes <span class="admin-contador">· hoy se crearon {data.creadosHoy}</span>
          </h3>
          <div class="admin-form">
            {CAMPOS.map(({ k, texto, ayuda }) => (
              <label key={k} class="campo">
                <span>{texto}</span>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={topes[k]}
                  onInput={(e) => setTopes({ ...topes, [k]: Math.floor(Number((e.currentTarget as HTMLInputElement).value)) })}
                />
                <small class="texto-suave">{ayuda}</small>
              </label>
            ))}
            <fieldset class="campo">
              <legend>Productos donde puede valer el descuento</legend>
              {data.productos.map((p) => (
                <label key={p} class="admin-check">
                  <input
                    type="checkbox"
                    checked={topes.productos.includes(p)}
                    onChange={(e) =>
                      setTopes({ ...topes, productos: (e.currentTarget as HTMLInputElement).checked ? [...topes.productos, p] : topes.productos.filter((x) => x !== p) })
                    }
                  />{' '}
                  {nombrePlan(p)}
                </label>
              ))}
            </fieldset>
            <Button disabled={busy || topes.productos.length === 0} onClick={() => void guardar()}>
              Guardar topes
            </Button>
          </div>
          <h3>Conexiones autorizadas</h3>
          {data.conexiones.length === 0 ? (
            <p class="texto-suave">Todavía nadie conectó el conector.</p>
          ) : (
            <div class="admin-tabla-scroll">
              <table class="admin-tabla admin-tabla-izq">
                <thead>
                  <tr>
                    <th>Quién</th>
                    <th>Cliente</th>
                    <th>Autorizada</th>
                    <th>Último uso</th>
                    <th>Cupones</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.conexiones.map((k) => (
                    <tr key={k.id}>
                      <td>{k.email}</td>
                      <td>{k.cliente === '' ? '—' : k.cliente}</td>
                      <td>{fecha(k.creada)}</td>
                      <td>{fecha(k.ultimoUso)}</td>
                      <td>{k.cupones}</td>
                      <td>
                        {k.revocada !== null ? (
                          <span class="texto-suave">Revocada el {fecha(k.revocada)}</span>
                        ) : (
                          <Button kind="contorno" disabled={busy} onClick={() => void revocar(k.id)}>
                            Revocar
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
