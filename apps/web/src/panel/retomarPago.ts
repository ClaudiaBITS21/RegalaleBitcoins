import { deriveGift, masterRootFromMnemonic, type Network } from '@regalale/core';
import type { AccountGift } from '../account.ts';

// «Terminar de pagar» (aj-011, handoff 3/12/2026): volver a mostrar el pago de un regalo que quedó
// sin pagar. La dirección es la del regalo ya creado, calculada en el navegador con la clave
// maestra como al armarlo, y tiene que coincidir con la que tiene el servidor: si no, no se muestra
// nada. No se crea un regalo ni una dirección nueva, y el servidor no guarda nada nuevo.

type PayGift = Pick<AccountGift, 'estado' | 'sats' | 'indice' | 'idioma' | 'rutaRecupero' | 'direccion' | 'satsEsperados'>;

/** Un regalo sin ningún pago, que se puede retomar (los de recupero avanzado, no: su dirección depende además de la billetera). */
export function canResumePayment(g: PayGift): boolean {
  return g.estado === 'esperando' && (g.sats === null || g.sats === '0') && g.indice !== null && (g.rutaRecupero ?? null) === null && g.direccion !== undefined && g.satsEsperados !== null;
}

/** A dónde y cuánto pagar, o null si la dirección calculada no es la del regalo. */
export function paymentOf(master: string, g: PayGift, network: Network): { address: string; sats: bigint } | null {
  if (!canResumePayment(g)) return null;
  const address = deriveGift(masterRootFromMnemonic(master), g.indice as number, g.idioma, network).address;
  if (address !== g.direccion) return null;
  return { address, sats: BigInt(g.satsEsperados as string) };
}
