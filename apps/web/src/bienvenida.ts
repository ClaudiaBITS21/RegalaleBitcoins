import type { Products } from './api.ts';
import type { Key } from './i18n/index.ts';

// Lo gratis (aj-004, handoff 3/12/2026): cuántos regalos y listas trae la bienvenida sale siempre de
// lo que se configuró en el admin («Lo gratis (bienvenida)»), igual que la tabla de Precios. Nunca un
// número escrito a mano en los textos.

export interface Bienvenida {
  readonly regalos: number;
  readonly listas: number;
}

/** Lo que trae la bienvenida según /api/productos, o null si todavía no se sabe. */
export function welcomeOf(products: Products | null): Bienvenida | null {
  const p = products?.productos.find((x) => x.codigo === 'bienvenida');
  if (p === undefined) return null;
  return { regalos: p.regalos, listas: p.listasCumple + p.listasOtras };
}

type T = (key: Key, vars?: Readonly<Record<string, string | number>>) => string;

/** «5 regalos», «3 regalos y 1 lista»: con su plural y el número en el formato del idioma. */
export function welcomeText(b: Bienvenida, t: T, lang: string): string {
  const n = (x: number) => new Intl.NumberFormat(lang).format(x);
  const regalos = b.regalos === 1 ? t('gratis.unRegalo') : t('gratis.nRegalos', { n: n(b.regalos) });
  if (b.listas === 0) return regalos;
  const listas = b.listas === 1 ? t('gratis.unaLista') : t('gratis.nListas', { n: n(b.listas) });
  return t('gratis.y', { a: regalos, b: listas });
}
