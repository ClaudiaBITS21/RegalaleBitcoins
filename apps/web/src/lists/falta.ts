import type { Key } from '../i18n/index.ts';

/**
 * Lo primero que falta para poder seguir al armar una lista (aj-002, handoff 3/12/2026): la
 * pantalla lo dice debajo de «Seguir», que sigue deshabilitado mientras falte algo.
 */
export function faltaLista(
  d: {
    readonly forWhom: string;
    readonly title: string;
    readonly occasion: boolean;
    readonly message: string;
    readonly pesos: boolean;
    readonly dato: string;
    readonly titular: string;
    /** El resultado de checkCobro (CobroFields.tsx). */
    readonly cobro: { readonly ok: true } | { readonly ok: false; readonly error: Key | null };
    readonly convert: boolean;
  },
  limits: { readonly title: number; readonly message: number },
): Key | null {
  if (d.forWhom.trim() === '') return 'lista.falta.para';
  if (d.title.trim() === '') return 'lista.falta.titulo';
  if (!d.occasion) return 'lista.falta.ocasion';
  if ([...d.title.trim()].length > limits.title) return 'lista.falta.tituloLargo';
  if ([...d.message].length > limits.message) return 'lista.falta.mensajeLargo';
  if (d.pesos) {
    if (d.dato.trim() === '') return 'lista.falta.dato';
    // Dato con formato inválido: el error de abajo del campo dice cuál es; acá, solo que hay que revisarlo.
    if (!d.cobro.ok) return d.cobro.error !== null ? 'lista.falta.datoInvalido' : d.titular.trim() === '' ? 'lista.falta.titular' : 'lista.falta.dato';
    if (!d.convert) return 'lista.falta.compromiso';
  }
  return null;
}
