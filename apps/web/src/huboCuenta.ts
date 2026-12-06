// aj-016 (handoff 4/12/2026): marca en este navegador de que ya hubo una cuenta. Es un dato local:
// no dice quién es y al servidor solo llega como sí o no en un alta nueva (la segunda cuenta de
// un navegador recibe los regalos gratis al confirmar su mail). Un freno liviano a propósito: se
// saltea con otra ventana privada, otro navegador o borrando los datos del sitio.

const KEY = 'regalale.huboCuenta';

export function hadAccountHere(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

export function markAccountHere(): void {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    // Sin almacenamiento: no queda marca.
  }
}
