import { useEffect, useState } from 'preact/hooks';
import { ApiFailure, api } from '../api.ts';
import { Button, Notice } from '../ui.tsx';

// Exchanges, link de invitación (plan del 29/11). Herramienta interna: solo en castellano. Cada
// pedido con su logo, links, países y si el mail de la cuenta es del dominio del link (E5).
// Aprobar, pausar, reactivar o marcar el plus pide la passkey y queda en registro_admin. Los números
// son los totales del embudo por su link (12 semanas), nunca por persona.

type Data = Awaited<ReturnType<typeof api.adminExchanges>>;

const ESTADO: Readonly<Record<string, string>> = { borrador: 'Borrador (no pidió la activación)', pendiente: 'Pendiente de aprobación', activo: 'Activo', pausado: 'Pausado' };
const ANALISIS: Readonly<Record<string, string>> = { sin_analizar: 'Sin analizar', ok: 'OK', atencion: 'Atención', alerta: 'Alerta' };

const NUMEROS: ReadonlyArray<readonly [string, string]> = [
  ['visita', 'Visitas por su link'],
  ['regalo_creado', 'Regalos armados'],
  ['pago_visto', 'Regalos con fondos'],
  ['clic_comprar', 'Clics a comprar'],
];

const errorText = (e: unknown): string => {
  if (!(e instanceof ApiFailure)) return 'No se pudo completar.';
  if (e.code === 'passkey_requerida') return 'Hace falta entrar con tu passkey (no alcanza el link por mail).';
  if (e.code === 'mail_de_otro_dominio') return 'El mail de la cuenta no es del dominio del link de compra: tildá la excepción si lo confirmaste por otro lado.';
  if (e.code === 'slug_invalido') return 'El slug va en minúsculas, números y guiones.';
  return 'No se pudo completar.';
};

export function AdminExchangesPanel() {
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slugs, setSlugs] = useState<Record<string, string>>({});
  const [exception, setException] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState<Record<string, { nivel: string; nota: string }>>({});
  const [copied, setCopied] = useState(false);

  const load = async () => {
    try {
      setData(await api.adminExchanges());
    } catch (e) {
      setError(errorText(e));
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const act = async (id: string, b: Parameters<typeof api.adminExchangeAction>[1]) => {
    setBusy(true);
    setError(null);
    try {
      await api.adminExchangeAction(id, b);
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (data === null) return error === null ? <p class="texto-suave">Cargando…</p> : <Notice kind="error">{error}</Notice>;
  return (
    <section class="admin-seccion">
      <h2>Exchanges</h2>
      <p class="texto-suave">
        Link de invitación (versión gratis). Nada es público hasta que lo aprobás. Antes de activar el primero en producción: el visto bueno del abogado (RG 1172/2026).
      </p>
      {error !== null && <Notice kind="error">{error}</Notice>}
      {data.exchanges.length === 0 && <p>Todavía no hay exchanges.</p>}
      {/* Para pedirle a Claude el análisis: nombre, web y países de los que faltan (nada de cuentas ni mails). */}
      {data.exchanges.some((x) => x.analisis === 'sin_analizar') && (
        <p>
          <Button
            kind="contorno"
            onClick={async () => {
              const text = data.exchanges
                .filter((x) => x.analisis === 'sin_analizar')
                .map((x) => `- ${x.nombre} · ${x.linkCompra} · países: ${x.paises.join(', ')}`)
                .join('\n');
              try {
                await navigator.clipboard.writeText(`Analizá estos exchanges:\n${text}`);
                setCopied(true);
              } catch {
                // Sin portapapeles.
              }
            }}
          >
            {copied ? 'Copiado: pegáselo a Claude' : `Copiar los sin analizar (${data.exchanges.filter((x) => x.analisis === 'sin_analizar').length})`}
          </Button>
        </p>
      )}
      <ul class="admin-lista">
        {data.exchanges.map((x) => (
          <li key={x.id} class="admin-item">
            <div class="admin-item-cabeza">
              {x.logo !== null && <img class="exchange-logo" src={x.logo} alt="" />}
              <strong>{x.nombre}</strong> · {ESTADO[x.estado] ?? x.estado}
              {x.plus && ' · con plus'}
              {x.paises.includes('AR') && (x.convenioAr == null ? ' · Argentina: falta convenio' : ` · Argentina: convenio del ${new Date(x.convenioAr).toLocaleDateString('es-AR')}`)} · Análisis: <strong>{ANALISIS[x.analisis] ?? x.analisis}</strong>
              {x.analisisFecha !== null && ` (${new Date(x.analisisFecha).toLocaleDateString('es-AR')})`}
            </div>
            <p>
              Web:{' '}
              <a href={x.linkCompra} target="_blank" rel="noopener noreferrer">
                {x.linkCompra}
              </a>
              <br />
              Países: {x.paises.join(', ')}
              <br />
              {x.mailDelDominio ? 'El mail de la cuenta es del dominio del link.' : <strong>El mail de la cuenta NO es del dominio del link{x.excepcionDominio ? ' (con excepción aprobada).' : '.'}</strong>}
              {!x.conLogo && (
                <>
                  <br />
                  <strong>Sin logo.</strong>
                </>
              )}
            </p>
            {x.estado === 'pendiente' && (
              <div class="admin-acciones">
                <label class="campo">
                  <span>Slug (regalalebitcoin.com/de/…)</span>
                  <input type="text" value={slugs[x.id] ?? x.slug} onInput={(e) => setSlugs((s) => ({ ...s, [x.id]: (e.currentTarget as HTMLInputElement).value }))} />
                </label>
                {!x.mailDelDominio && !x.excepcionDominio && (
                  <label class="casilla">
                    <input type="checkbox" checked={exception[x.id] === true} onChange={(e) => setException((s) => ({ ...s, [x.id]: (e.currentTarget as HTMLInputElement).checked }))} />
                    <span>Lo confirmé por otro lado: aprobar con un mail de otro dominio</span>
                  </label>
                )}
                <Button disabled={busy} onClick={() => void act(x.id, { accion: 'aprobar', slug: slugs[x.id] ?? x.slug, excepcionDominio: exception[x.id] === true })}>
                  Aprobar
                </Button>
              </div>
            )}
            {x.estado === 'activo' && (
              <p>
                Link: <span class="mono">regalalebitcoin.com/de/{x.slug}</span>
              </p>
            )}
            <div class="admin-acciones">
              {x.estado === 'activo' && (
                <Button kind="contorno" disabled={busy} onClick={() => void act(x.id, { accion: 'pausar' })}>
                  Pausar
                </Button>
              )}
              {x.estado === 'pausado' && (
                <Button kind="contorno" disabled={busy} onClick={() => void act(x.id, { accion: 'reactivar' })}>
                  Reactivar
                </Button>
              )}
              <Button kind="contorno" disabled={busy} onClick={() => void act(x.id, { accion: 'plus', plus: !x.plus })}>
                {x.plus ? 'Quitar el plus' : 'Marcar el plus'}
              </Button>
              {/* Argentina (7/12/2026): sin el convenio firmado no se muestra ahí. */}
              {x.paises.includes('AR') && (
                <Button kind="contorno" disabled={busy} onClick={() => void act(x.id, { accion: 'convenio', firmado: x.convenioAr == null })}>
                  {x.convenioAr == null ? 'Marcar convenio de Argentina firmado' : 'Quitar el convenio de Argentina'}
                </Button>
              )}
            </div>
            <div class="admin-acciones">
              <label class="campo">
                <span>Análisis interno</span>
                <select
                  value={notes[x.id]?.nivel ?? x.analisis}
                  onChange={(e) => setNotes((n) => ({ ...n, [x.id]: { nivel: (e.currentTarget as HTMLSelectElement).value, nota: n[x.id]?.nota ?? x.analisisNota ?? '' } }))}
                >
                  {Object.entries(ANALISIS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label class="campo">
                <span>Nota</span>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={notes[x.id]?.nota ?? x.analisisNota ?? ''}
                  onInput={(e) => setNotes((n) => ({ ...n, [x.id]: { nivel: n[x.id]?.nivel ?? x.analisis, nota: (e.currentTarget as HTMLTextAreaElement).value } }))}
                />
              </label>
              <Button
                kind="contorno"
                disabled={busy || notes[x.id] === undefined}
                onClick={() => void act(x.id, { accion: 'analisis', nivel: notes[x.id]?.nivel ?? x.analisis, nota: notes[x.id]?.nota ?? '' })}
              >
                Guardar análisis
              </Button>
            </div>
            <table class="admin-tabla">
              <tbody>
                {NUMEROS.map(([k, label]) => (
                  <tr key={k}>
                    <td>{label}</td>
                    <td>{x.numeros[k] ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </li>
        ))}
      </ul>
    </section>
  );
}
