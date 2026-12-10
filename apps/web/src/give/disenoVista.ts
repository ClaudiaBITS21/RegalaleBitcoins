// Desde cuándo rige el diseño de la imagen para compartir el link de un regalo. Las de antes se
// rehacen desde «Mis regalos» (panel/rehacerVistas.ts). Sin dependencias, para poder probarlo.

/** El diseño actual (Claudia, 04/11/2026). */
export const DISENO_VISTA = '2026-11-04T10:53:00Z';

/**
 * En inglés y portugués cambió el logotipo de la imagen (Gift’em Bitcoin y Gift em Bitcoin,
 * 10/12/2026): las de esos idiomas se rehacen si son de antes. Al publicar, poner acá el momento
 * del deploy, para que también se rehagan las que se armen hasta entonces.
 */
export const DISENO_VISTA_GIFTEM = '2026-12-10T12:00:00Z';

/** Desde cuándo rige el diseño de la imagen de un regalo, según su idioma. */
export const disenoVistaDe = (lang: string): string => (lang === 'en' || lang === 'pt' ? DISENO_VISTA_GIFTEM : DISENO_VISTA);

/**
 * Si la imagen de un regalo es de un diseño anterior (o no tiene) y conviene rehacerla.
 * `vistaCreada`: undefined si el servidor no lo informa (no se toca), null si no tiene imagen.
 */
export function vistaVieja(idioma: string, vistaCreada: string | null | undefined): boolean {
  if (vistaCreada === undefined) return false;
  return vistaCreada === null || Date.parse(vistaCreada) < Date.parse(disenoVistaDe(idioma));
}
