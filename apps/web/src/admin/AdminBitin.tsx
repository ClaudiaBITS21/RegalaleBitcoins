import { useEffect, useState } from 'preact/hooks';
import { api, ApiFailure } from '../api.ts';
import { actualizarBitin } from '../bitin/config.ts';
import { ESCENAS_BITIN, ETIQUETAS_BITIN, type EscenaBitin, type BitinFila, type BitinConfig } from '../bitin/escenas.ts';
import { es, type Key } from '../i18n/es.ts';
import { Button, Notice } from '../ui.tsx';

const nueva = (escena: EscenaBitin): BitinFila => ({ escena, visible: true, titulo: null, texto: null, texto_de: null });
const base = (escena: EscenaBitin, campo: string) => es[`bitin.${escena}.${campo}` as Key] ?? '';
export function AdminBitinPanel() {
  const [config, setConfig] = useState<BitinConfig | null>(null);
  const [escena, setEscena] = useState<EscenaBitin>('home');
  const [draft, setDraft] = useState<BitinFila>(nueva('home'));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    let mounted = true;
    api.adminBitin().then(c => {
      if (mounted) { setConfig(c); setDraft(c.escenas.find(r => r.escena === 'home') ?? nueva('home')); }
    }).catch(() => { if (mounted) { setError(true); setNotice('No se pudo cargar Bitín. Recargá para reintentar.'); } });
    return () => { mounted = false; };
  }, []);
  function elegir(next: EscenaBitin) {
    setEscena(next);
    setDraft(config?.escenas.find(r => r.escena === next) ?? nueva(next));
    setNotice('');
  }
  async function guardar(row: BitinFila) {
    setBusy(true); setNotice(''); setError(false);
    try {
      const clean = (value: string | null, original: string) => value === null || value.trim() === '' || value === original ? null : value;
      const c = await api.adminSetBitin({ ...row, titulo: clean(row.titulo, base(row.escena, 'titulo')), texto: clean(row.texto, base(row.escena, 'texto')), texto_de: clean(row.texto_de, base(row.escena, 'textoDe')) });
      setConfig(c); actualizarBitin(c); setDraft(c.escenas.find(r => r.escena === row.escena) ?? nueva(row.escena));
      setNotice('Cambios guardados. Se aplican al abrir o recargar la web.');
    } catch (e) {
      setError(true);
      setNotice(e instanceof ApiFailure && e.code === 'passkey_requerida' ? 'Ingresá con tu passkey para guardar.' : 'No se pudieron guardar los cambios.');
    } finally { setBusy(false); }
  }
  function campo(key: 'titulo' | 'texto' | 'texto_de', label: string, max: number, original: string) {
    return <label class="campo"><span>{label}</span><textarea rows={key === 'titulo' ? 2 : 5} maxLength={max}
      value={draft[key] ?? original} disabled={busy}
      onInput={e => { const value = e.currentTarget.value; setDraft(d => ({ ...d, [key]: value })); }} /></label>;
  }
  const title = escena !== 'home' && escena !== 'homeLista';
  const hasText = escena !== 'homeLista';
  const named = escena === 'bienvenida' || escena === 'palabras';
  return <section class="admin-bloque admin-bitin">
    <h2>Bitín</h2><p>Elegí dónde aparece el compañero y editá sus textos en español (vos). Los usuarios no tienen controles para ocultarlo. No cambia ningún paso ni aviso de seguridad.</p>
    {notice !== '' && <Notice kind={error ? 'error' : 'ok'}>{notice}</Notice>}
    {config !== null && <>
      <label class="campo"><span>Pantalla</span><select value={escena} disabled={busy} onChange={e => elegir(e.currentTarget.value as EscenaBitin)}>
        {ESCENAS_BITIN.map(k => <option key={k} value={k}>{ETIQUETAS_BITIN[k]}{config.escenas.find(r => r.escena === k)?.visible === false ? ' (oculto)' : ''}</option>)}
      </select></label>
      <label class="campo"><span><input type="checkbox" checked={draft.visible} disabled={busy} onChange={e => { const visible = e.currentTarget.checked; setDraft(d => ({ ...d, visible })); }} /> Mostrar a Bitín en esta pantalla (todos los idiomas)</span></label>
      {title && campo('titulo', 'Título', 100, base(escena, 'titulo'))}
      {hasText && campo('texto', 'Mensaje', 650, base(escena, 'texto'))}
      {named && campo('texto_de', 'Mensaje cuando conocemos quién regaló (usá {de} para su nombre)', 650, base(escena, 'textoDe'))}
      {draft.visible && hasText && <aside class="bitin-globo"><strong>{title ? draft.titulo ?? base(escena, 'titulo') : 'Bitín'}</strong><p>{draft.texto ?? base(escena, 'texto')}</p></aside>}
      <Button disabled={busy} onClick={() => void guardar(draft)}>{busy ? 'Guardando…' : 'Guardar cambios'}</Button>
      <Button kind="contorno" disabled={busy} onClick={() => void guardar(nueva(escena))}>Restaurar texto y visibilidad originales</Button>
    </>}
    {config === null && !error && <p class="texto-suave">Cargando…</p>}
  </section>;
}
