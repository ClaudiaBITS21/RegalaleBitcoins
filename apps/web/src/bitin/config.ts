import { useEffect, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { format, type Key } from '../i18n/index.ts';
import { pluralizarEditado, sonVarios } from '../i18n/varios.ts';
import { useI18n } from '../ui.tsx';
import type { BitinConfig, EscenaBitin } from './escenas.ts';

let cache: BitinConfig | null = null;
let pendiente: Promise<BitinConfig> | null = null;
const listeners = new Set<(config: BitinConfig) => void>();
export function actualizarBitin(config: BitinConfig) {
  cache = config;
  listeners.forEach(fn => fn(config));
}
function cargar() {
  if (pendiente === null) {
    pendiente = api.bitin().catch(() => ({ escenas: [] })).then(config => {
      actualizarBitin(config);
      return config;
    }).finally(() => { pendiente = null; });
  }
  return pendiente;
}
export function useBitinConfig() {
  const [config, setConfig] = useState(cache);
  useEffect(() => {
    listeners.add(setConfig);
    if (cache === null) void cargar();
    return () => { listeners.delete(setConfig); };
  }, []);
  return config;
}
/** Los textos administrados son ES vos; el estado visible aplica a todos los idiomas. */
export function useBitinEscena(escena: EscenaBitin) {
  const { t, lang, trato } = useI18n();
  const config = useBitinConfig();
  const row = config?.escenas.find(x => x.escena === escena);
  const vos = lang === 'es' && trato === 'vos';
  return {
    visible: config !== null && row?.visible !== false,
    titulo: escena === 'home' || escena === 'homeLista' ? '' : (vos ? row?.titulo : null) ?? t(`bitin.${escena}.titulo` as Key),
    texto: (de?: string | null) => {
      if (escena === 'homeLista') return '';
      const named = Boolean(de) && (escena === 'bienvenida' || escena === 'palabras');
      const override = vos ? (named ? row?.texto_de : row?.texto) : null;
      return override != null ? format(named && sonVarios(de) ? pluralizarEditado(override) : override, { de: de ?? '' }) : t(`bitin.${escena}.${named ? 'textoDe' : 'texto'}` as Key, { de: de ?? '' });
    },
  };
}
