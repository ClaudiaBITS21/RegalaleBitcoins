import { useEffect, useState } from 'preact/hooks';
import { visitOrigin } from './origen.ts';
import { browserCountryCode } from './pais.ts';

// Exchange que invita (plan de exchanges, 29/11; E1 a E7 aprobados por la responsable). Quien entra
// por /de/<slug> queda con el origen ex:<slug> por una semana (origen.ts). Si ese exchange está
// aprobado y opera en el país que dice el navegador, la web muestra la franja y lo pone primero en
// «¿No tenés bitcoin?». Un slug desconocido, pausado o de otro país: la web se ve normal.

export interface InvitingExchange {
  readonly nombre: string;
  readonly slug: string;
  readonly linkCompra: string;
  readonly paises: readonly string[];
  readonly logo: string;
  /** Con el plus aparece en «Vendelos» para quien recibe (handoff 1/12/2026). */
  readonly plus?: boolean;
}

/** El slug del exchange por cuyo link llegó la visita (aunque no esté aprobado), o null. */
export function invitingSlug(origen: string = visitOrigin()): string | null {
  const m = /^ex:([a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?)$/.exec(origen);
  return m?.[1] ?? null;
}

/** Si el exchange se muestra en este país. Sin país reconocible, no se muestra. */
export const showsIn = (ex: Pick<InvitingExchange, 'paises'>, country: string | null): boolean => country !== null && ex.paises.includes(country);

let pending: Promise<InvitingExchange | null> | null = null;

async function load(): Promise<InvitingExchange | null> {
  const slug = invitingSlug();
  if (slug === null) return null;
  try {
    const res = await fetch(`/api/exchanges/${slug}`, { credentials: 'omit' });
    if (!res.ok) return null;
    const ex = (await res.json()) as InvitingExchange;
    return showsIn(ex, browserCountryCode()) ? ex : null;
  } catch {
    return null;
  }
}

/** El exchange que invita a esta visita, si corresponde mostrarlo (se pide una sola vez). */
export function useInvitingExchange(): InvitingExchange | null {
  const [ex, setEx] = useState<InvitingExchange | null>(null);
  useEffect(() => {
    if (invitingSlug() === null) return;
    pending ??= load();
    let alive = true;
    void pending.then((v) => alive && setEx(v));
    return () => {
      alive = false;
    };
  }, []);
  return ex;
}

const bySlug = new Map<string, Promise<InvitingExchange | null>>();

/** Un exchange activo por su slug, en cualquier país (null si no existe, no está activo o no hay red). */
export function activeExchange(slug: string): Promise<InvitingExchange | null> {
  let p = bySlug.get(slug);
  if (p === undefined) {
    p = fetch(`/api/exchanges/${encodeURIComponent(slug)}`, { credentials: 'omit' })
      .then(async (r) => (r.ok ? ((await r.json()) as InvitingExchange) : null))
      .catch(() => null);
    bySlug.set(slug, p);
  }
  return p;
}

/** El exchange activo de ese slug (null mientras carga o si no hay). */
export function useActiveExchange(slug: string | null): InvitingExchange | null {
  const [ex, setEx] = useState<InvitingExchange | null>(null);
  useEffect(() => {
    if (slug === null) {
      setEx(null);
      return;
    }
    let alive = true;
    void activeExchange(slug).then((v) => alive && setEx(v));
    return () => {
      alive = false;
    };
  }, [slug]);
  return ex;
}

export type VentaVariante = 'si' | 'no' | 'invita';

/**
 * Qué bloque del exchange va en «Vendelos» (handoff 1/12/2026, punto 4): solo con el plus y en un
 * país donde opera. El del regalo según lo que eligió quien regaló; sin respuesta, nada. Si el
 * regalo no trae exchange, el que invitó a esta visita («Te invita…»).
 */
export function sellBlock(
  gift: { readonly ex?: string | null; readonly recomienda?: boolean | null },
  giftEx: Pick<InvitingExchange, 'paises' | 'plus'> | null,
  visitEx: Pick<InvitingExchange, 'paises' | 'plus'> | null,
  country: string | null,
): VentaVariante | null {
  if (gift.ex != null) {
    if (giftEx === null || giftEx.plus !== true || !showsIn(giftEx, country) || gift.recomienda == null) return null;
    return gift.recomienda ? 'si' : 'no';
  }
  return visitEx !== null && visitEx.plus === true && showsIn(visitEx, country) ? 'invita' : null;
}

/**
 * La nota debajo del botón en «Vendelos» (handoff 7/12/2026): es un espacio pago y lo dice, en todos
 * los casos, con «{Exchange} apoya a Regalale Bitcoin.». Con «Sí», antes, de quién es la
 * recomendación. Nunca «patrocinado». Solo en «Vendelos»: la franja y «¿No tenés bitcoin?» no.
 */
export function sellNoteKeys(variante: VentaVariante, conNombre: boolean): readonly ('ex.vender.nota' | 'ex.vender.notaAnonimo' | 'ex.vender.apoya')[] {
  if (variante === 'si') return [conNombre ? 'ex.vender.nota' : 'ex.vender.notaAnonimo', 'ex.vender.apoya'];
  return ['ex.vender.apoya'];
}
