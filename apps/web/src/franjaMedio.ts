import { useEffect, useState } from 'preact/hooks';
import { api } from './api.ts';
import { pendingCoupon } from './cuponPendiente.ts';

// Franja «Te invita…» para quien entró por el link de un cupón con nombre y logo de quien lo
// promueve (un medio, una empresa; 6/12/2026). Como la de los exchanges: dura 7 días en este
// navegador y se apaga cuando el código ya se usó (deja de estar pendiente), se agotó o venció.

const KEY = 'regalale.cuponFranja';
const DAY_MS = 24 * 60 * 60 * 1000;
export const FRANJA_DIAS = 7;

/** Anota el código para la franja, por 7 días (al abrir la página de un cupón que tiene socio). */
export function rememberMediaCoupon(codigo: string, now = Date.now()): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ codigo, vence: now + FRANJA_DIAS * DAY_MS }));
  } catch {
    // Sin almacenamiento: sin franja.
  }
}

/** El código de la franja, si sigue vigente y pendiente de usar. */
export function mediaCouponCode(saved: string | null, pending: string | null, now = Date.now()): string | null {
  try {
    const v = JSON.parse(saved ?? 'null') as { codigo?: unknown; vence?: unknown } | null;
    if (v === null || typeof v.codigo !== 'string' || typeof v.vence !== 'number' || v.vence <= now) return null;
    return pending === v.codigo ? v.codigo : null;
  } catch {
    return null;
  }
}

export interface MediaStrip {
  readonly nombre: string;
  readonly logo: string;
  /** El sitio del medio (https), si lo cargaron: el nombre y el logo llevan ahí. */
  readonly link: string | null;
  readonly codigo: string;
  readonly cupon: Parameters<typeof import('./cuponTexto.ts').couponText>[2];
}

let pending: Promise<MediaStrip | null> | null = null;

async function load(): Promise<MediaStrip | null> {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    return null;
  }
  const codigo = mediaCouponCode(saved, pendingCoupon());
  if (codigo === null) return null;
  try {
    const k = await api.invitation(codigo);
    if (k.socio == null || k.conLogo !== true || k.corto === undefined) return null;
    return { nombre: k.socio, logo: `/api/c/${k.corto}/logo.png`, link: k.socioLink?.startsWith('https://') === true ? k.socioLink : null, codigo: k.codigo, cupon: k };
  } catch {
    // Agotado, vencido o sin conexión: sin franja.
    return null;
  }
}

/** La franja del cupón que invitó a esta visita, si corresponde (se pide una sola vez). */
export function useMediaStrip(): MediaStrip | null {
  const [m, setM] = useState<MediaStrip | null>(null);
  useEffect(() => {
    pending ??= load();
    let alive = true;
    void pending.then((v) => alive && setM(v));
    return () => {
      alive = false;
    };
  }, []);
  return m;
}
