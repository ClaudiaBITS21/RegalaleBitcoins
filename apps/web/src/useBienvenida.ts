import { useEffect, useState } from 'preact/hooks';
import { api } from './api.ts';
import { type Bienvenida, welcomeOf } from './bienvenida.ts';

/** Lo gratis configurado en el admin (aj-004); null mientras no se sabe o si no se pudo leer. */
export function useBienvenida(): Bienvenida | null {
  const [b, setB] = useState<Bienvenida | null>(null);
  useEffect(() => {
    let alive = true;
    api
      .products()
      .then((p) => alive && setB(welcomeOf(p)))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return b;
}
