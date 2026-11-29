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
