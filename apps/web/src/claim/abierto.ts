import type { GiftView } from '../api.ts';

/**
 * Abierto por quien lo recibió (handoff 30/11/2026): «¿Qué hago con mis bitcoin?» se muestra solo
 * entonces. No cuenta si lo recuperó quien lo regaló.
 */
export function openedByRecipient(gift: Pick<GiftView, 'estado' | 'reclamo'>): boolean {
  return (gift.estado === 'reclamado' || gift.estado === 'retirado') && gift.reclamo?.tipo !== 'recupero';
}

export type Momento = 'sinAbrir' | 'abierto' | 'recuperado';

/** Para la franja de quien regaló: sin abrir, abierto por quien lo recibió, o recuperado por él. */
export function momentOf(gift: Pick<GiftView, 'estado' | 'reclamo'>): Momento {
  if (gift.estado === 'recuperado' || gift.reclamo?.tipo === 'recupero') return 'recuperado';
  return openedByRecipient(gift) ? 'abierto' : 'sinAbrir';
}
