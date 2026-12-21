import { useBitinEscena } from '../bitin/config.ts';
import { BitinFigura } from '../bitin/Personaje.tsx';
import type { BitinEscena } from '../bitin/escenas.ts';
export type { BitinEscena } from '../bitin/escenas.ts';

const POSE: Record<BitinEscena, 'saludo' | 'camina'> = {
  entrada: 'saludo',
  bienvenida: 'saludo',
  palabras: 'camina',
  billetera: 'camina',
  guia: 'camina',
  direccion: 'camina',
  exchange: 'camina',
  confirmar: 'camina',
  cara: 'camina',
  enviado: 'saludo',
  programado: 'camina',
  opciones: 'saludo',
  regalar: 'saludo',
  personalizar: 'camina',
  listaInvitado: 'saludo',
  listaMonto: 'camina',
  listaPesos: 'camina',
  montoRegalo: 'camina',
  listaCrear: 'saludo',
};


/** Guía editorial: no modifica decisiones del flujo ni validaciones. */
export function Bitin({ escena, de, ocasion }: { readonly escena: BitinEscena; readonly de?: string | null; readonly ocasion?: string | undefined }) {
  const contenido = useBitinEscena(escena);
  if (!contenido.visible) return null;
  const pose = POSE[escena];
  return <aside class={`bitin bitin-${escena}`} aria-label="Bitín">
    <div class="bitin-fila">
      <BitinFigura className={`bitin-figura bitin-${pose}`} pose={pose} ocasion={ocasion}/>
      <div class="bitin-globo"><strong>{contenido.titulo}</strong><p>{contenido.texto(de)}</p></div>
    </div>
  </aside>;
}
