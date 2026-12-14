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

type CampoTope = Exclude<keyof ConnectorLimits, 'productos'>;

// Dos grupos (handoff 14/12/2026): qué puede dar un cupón y cuántos. Campos angostos en grilla.
const GRUPOS: ReadonlyArray<{ titulo: string; campos: ReadonlyArray<{ k: CampoTope; texto: string; ayuda: string }> }> = [
  {
    titulo: 'Qué puede dar un cupón',
    campos: [
      { k: 'descuento', texto: 'Descuento máximo (%)', ayuda: 'De 1 a 100.' },
      { k: 'regalos', texto: 'Regalos extra', ayuda: 'Por persona. 0 = sin regalos.' },
      { k: 'listas', texto: 'Listas extra', ayuda: 'Por persona. 0 = sin listas.' },
      { k: 'dias', texto: 'Vigencia máxima (días)', ayuda: 'Desde el inicio. «Hasta» es obligatorio.' },
    ],
  },
  {
    titulo: 'Cuántos',
    campos: [
      { k: 'porDia', texto: 'Cupones por día', ayuda: 'Día de Buenos Aires. 0 frena al conector.' },
      { k: 'usos100', texto: 'Usos con 100 %', ayuda: 'Personas por cupón gratis.' },
      { k: 'usos', texto: 'Usos con menos de 100 %', ayuda: 'Personas por cupón con descuento parcial.' },
    ],
  },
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
  const fecha = (iso: string | null) =>
    iso === null ? '—' : new Date(iso).toLocaleString(lang, { day: 'numeric', month: 'numeric', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  const [copiada, setCopiada] = useState(false);
  const copiarUrl = async () => {
    if (data === null) return;
    try {
      await navigator.clipboard.writeText(data.url);
      setCopiada(true);
      window.setTimeout(() => setCopiada(false), 2000);
    } catch {
      setError('No se pudo copiar: seleccioná la URL a mano.');
    }
  };

  return (
    <section class="admin-bloque admin-conector">
      <div class="admin-cabecera-seccion">
        <h2>Conector In House</h2>
      </div>
      {error !== null && <Notice kind="error">{error}</Notice>}
      {aviso !== null && <Notice kind="ok">{aviso}</Notice>}
      {data === null || topes === null ? (
        error === null && <p class="texto-suave cargando">Cargando…</p>
      ) : (
        <>
          <div class="conector-resumen">
            <div class="conector-url">
              <code>{data.url}</code>
              <button type="button" class="cupones-accion" onClick={() => void copiarUrl()}>
                {copiada ? 'Copiada ✓' : 'Copiar'}
              </button>
            </div>
            <p class="conector-hoy">
              Hoy se crearon <strong>{data.creadosHoy}</strong> de {data.topes.porDia}
            </p>
          </div>
          <p class="texto-suave conector-nota">
            Se agrega en Claude como conector con esta URL; un admin con passkey aprueba la conexión. Solo crea, consulta y pausa cupones de descuento, dentro de estos topes.
          </p>
          <h3>Topes</h3>
          <div class="conector-topes">
            {GRUPOS.map(({ titulo, campos }) => (
              <div key={titulo} class="conector-grupo">
                <h4>{titulo}</h4>
                <div class="conector-grilla">
                  {campos.map(({ k, texto, ayuda }) => (
                    <label key={k} class="conector-tope">
                      <span>{texto}</span>
                      <input
                        type="number"
                        min={0}
                        inputMode="numeric"
                        value={topes[k]}
                        onInput={(e) => setTopes({ ...topes, [k]: Math.floor(Number((e.currentTarget as HTMLInputElement).value)) })}
                      />
                      <small>{ayuda}</small>
                    </label>
                  ))}
                </div>
              </div>
            ))}
            <div class="conector-grupo">
              <h4>Planes donde puede valer el descuento</h4>
              <div class="cupones-chips" role="group" aria-label="Planes">
                {data.productos.map((p) => (
                  <button
                    key={p}
                    type="button"
                    class="cupones-chip"
                    aria-pressed={topes.productos.includes(p)}
                    onClick={() => setTopes({ ...topes, productos: topes.productos.includes(p) ? topes.productos.filter((x) => x !== p) : [...topes.productos, p] })}
                  >
                    {nombrePlan(p)}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Button disabled={busy || topes.productos.length === 0} onClick={() => void guardar()}>
                Guardar topes
              </Button>
            </div>
          </div>
          <h3>Conexiones autorizadas</h3>
          {data.conexiones.length === 0 ? (
            <p class="texto-suave">Todavía nadie conectó el conector.</p>
          ) : (
            <div class="admin-tabla-scroll">
              <table class="admin-tabla admin-tabla-izq conector-conexiones">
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
                      <td class="admin-celda-larga" data-etiqueta="Quién">{k.email}</td>
                      <td data-etiqueta="Cliente">{k.cliente === '' ? '—' : k.cliente}</td>
                      <td data-etiqueta="Autorizada">{fecha(k.creada)}</td>
                      <td data-etiqueta="Último uso">{fecha(k.ultimoUso)}</td>
                      <td data-etiqueta="Cupones">{k.cupones}</td>
                      <td>
                        {k.revocada !== null ? (
                          <span class="texto-suave">Revocada el {fecha(k.revocada)}</span>
                        ) : (
                          <button type="button" class="cupones-accion conector-revocar" disabled={busy} onClick={() => void revocar(k.id)}>
                            Revocar
                          </button>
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
