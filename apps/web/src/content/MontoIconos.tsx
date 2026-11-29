// Íconos de escala para los montos sugeridos (handoff 2026-11-29, «monto "equivale a…"»): 25 →
// remera, 50 → jean, 100 → zapatillas. Trazo propio en la línea Confeti, sin marcas ni modelos.
// Son decorativos (aria-hidden): el monto sigue siendo el texto del botón y no se afirma ninguna
// equivalencia ni precio.

export type MontoIcono = 'remera' | 'jean' | 'zapatillas';

const TRAZOS: Readonly<Record<MontoIcono, readonly string[]>> = {
  remera: ['M8.5 3.5 4 5.8 2 9.5l3.2 1.6L6.5 10v10.5h11V10l1.3 1.1L22 9.5l-2-3.7-4.5-2.3c-.8 1.6-2 2.4-3.5 2.4s-2.7-.8-3.5-2.4Z'],
  jean: ['M6.5 3h11l1.2 18h-5.2L12 10l-1.5 11H5.3Z', 'M6.3 6.5h11.4', 'M12 6.5V10'],
  zapatillas: [
    'M2 18.5V12.8l4.6-1.3 3-4.5 3.6 2.6 2.5 1.6c3.6.5 6 2.2 6.3 5.1v2.2Z',
    'M2 15.8h20',
    'M10.4 9.4l1.3 1.5M12.4 10.6l1.1 1.4',
  ],
};

/** El ícono de cada monto sugerido, en orden, cuando los sugeridos son los de 25, 50 y 100. */
export function iconosDeMontos(usd: readonly number[]): readonly (MontoIcono | null)[] {
  const por: Readonly<Record<number, MontoIcono>> = { 25: 'remera', 50: 'jean', 100: 'zapatillas' };
  const todos = usd.length === 3 && usd.every((n) => por[n] !== undefined);
  return usd.map((n) => (todos ? (por[n] ?? null) : null));
}

export function IconoMonto({ icono }: { icono: MontoIcono }) {
  return (
    <svg class="opcion-monto-icono" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false">
      {TRAZOS[icono].map((d) => (
        <path key={d} d={d} fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      ))}
    </svg>
  );
}
