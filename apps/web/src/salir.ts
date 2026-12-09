import { accountApi } from './account.ts';
import { borrarBorrador, hayBorrador } from './give/borrador.ts';

// Salir o cambiar de cuenta desde el menú del ícono o el panel (handoff 9/12/2026). En los dos casos
// se borra el regalo a medio armar; si había uno, antes se pregunta. «Usar otra cuenta» del paso
// Guardar no pasa por acá: ahí el borrador se conserva.

/** Páginas que dependen de la cuenta: al salir se vuelven a cargar para quedar en su estado «afuera». */
const CON_CUENTA = /^\/(panel|admin|cupones|regalar)(\/|$)/;

/**
 * `aca`: sale y se queda en la página. `entrar`: sale y va a la pantalla de entrar del panel.
 * Devuelve false si la persona prefirió no salir para no perder el borrador.
 */
export async function salirDeLaCuenta(destino: 'aca' | 'entrar', avisoBorrador: string): Promise<boolean> {
  if (hayBorrador() && !window.confirm(avisoBorrador)) return false;
  borrarBorrador();
  await accountApi.logout().catch(() => null);
  if (destino === 'entrar') window.location.assign('/panel');
  else if (CON_CUENTA.test(window.location.pathname)) window.location.reload();
  return true;
}
