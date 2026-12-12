import { useEffect, useRef, useState } from 'preact/hooks';

/**
 * Los pasos de un flujo en el historial del navegador (aj-033, handoff 12/12/2026): el atrás del
 * sistema (botón o gesto del celu, flecha del navegador) vuelve un paso en vez de salir de la
 * pantalla, y el «adelante» lo retoma. Es lo mismo que ya hacía Regalar (`give/GivePage.tsx`).
 *
 * En el estado del historial va solo el número de paso y la tanda: nada de palabras, claves,
 * direcciones ni datos del regalo o de la lista. La tanda distingue los pasos de esta vuelta de los
 * de una vuelta anterior (o de una carga anterior de la página), que se saltean.
 */
export interface PasosHistorial<S> {
  readonly steps: readonly S[];
  /** Avanza a un paso nuevo (entra al historial). */
  readonly go: (s: S) => void;
  /** Vuelve un paso por el historial, para que haya un solo camino y no quede desfasado. */
  readonly back: () => void;
  /**
   * Un paso del que no se vuelve (regalo recibido, aporte creado): empieza una vuelta nueva con
   * ese solo paso. Los pasos anteriores quedan en el historial pero se saltean, así que el atrás
   * sale de la pantalla.
   */
  readonly finish: (s: S) => void;
}

interface EnHistorial {
  readonly paso: number;
  readonly tanda: number;
}

function leer(clave: string, state: unknown): EnHistorial | null {
  const e = state as Record<string, unknown> | null;
  const paso = e?.[clave];
  const tanda = e?.tanda;
  return typeof paso === 'number' && typeof tanda === 'number' ? { paso, tanda } : null;
}

/**
 * @param clave nombre del número de paso en el estado del historial (uno por flujo).
 * @param bloqueado mientras es true (enviando, pagando), el atrás del sistema no cambia nada.
 */
export function usePasosHistorial<S>(clave: string, initial: readonly S[], bloqueado = false): PasosHistorial<S> {
  const [steps, setSteps] = useState<readonly S[]>(initial);
  const tanda = useRef(0);
  // Los pasos que dejó el atrás, para que el «adelante» los retome.
  const undone = useRef<readonly S[]>([]);
  const bloqueadoRef = useRef(bloqueado);
  bloqueadoRef.current = bloqueado;
  const stepsRef = useRef(steps);
  stepsRef.current = steps;

  const estado = (paso: number) => ({ [clave]: paso, tanda: tanda.current });

  useEffect(() => {
    tanda.current = Date.now();
    // Sin URL: queda la de ahora (en abrir un regalo, ya sin la semilla del fragmento).
    window.history.replaceState(estado(1), '');
    for (let n = 2; n <= stepsRef.current.length; n++) window.history.pushState(estado(n), '');
    const onPop = (e: PopStateEvent) => {
      if (bloqueadoRef.current) return;
      const actual = leer(clave, e.state);
      // Una entrada que no es de los pasos (un ancla de la página): no cambia nada.
      if (actual === null) return;
      // Un paso de otra vuelta (o de antes de un paso sin vuelta atrás): se saltea.
      if (actual.tanda !== tanda.current) return window.history.back();
      const n = actual.paso;
      setSteps((prev) => {
        if (n === prev.length) return prev;
        if (n > prev.length) {
          // «Adelante»: retoma los pasos que había dejado el atrás (y los saca de la reserva).
          const retomados = undone.current.slice(0, n - prev.length);
          undone.current = undone.current.slice(retomados.length);
          return [...prev, ...retomados];
        }
        undone.current = [...prev.slice(n), ...undone.current];
        return prev.slice(0, n);
      });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const go = (s: S) => {
    window.history.pushState(estado(stepsRef.current.length + 1), '');
    undone.current = [];
    setSteps((prev) => [...prev, s]);
  };

  const back = () => {
    const actual = leer(clave, window.history.state);
    if (actual?.tanda === tanda.current && actual.paso === stepsRef.current.length && actual.paso > 1) window.history.back();
    else setSteps((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  };

  const finish = (s: S) => {
    tanda.current = Date.now();
    window.history.replaceState(estado(1), '');
    undone.current = [];
    setSteps([s]);
  };

  return { steps, go, back, finish };
}
