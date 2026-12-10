import type { Lang } from '@regalale/core';

// La marca según el idioma (pedido de Rodolfo, 10/12/2026), para los mails y la vista previa de los
// links: en castellano e italiano «Regalale Bitcoin»; en inglés «Gift’em Bitcoin» y en portugués
// «Gift em Bitcoin», con el dominio giftembitcoin.com. Es la misma tabla de la web
// (apps/web/src/marca.ts): un test controla que digan lo mismo.

export interface Marca {
  readonly nombre: string;
  /** La dirección que se muestra (no la de los links, que siguen en el dominio de siempre). */
  readonly dominio: string;
  /** Sufijo de las imágenes con el nombre escrito: og-en.jpg, mail/logo-naranja-en.png. */
  readonly sufijo: '' | '-en' | '-pt';
  /**
   * El nombre del remitente de los mails. Solo ASCII (apóstrofo recto): así no depende de cómo el
   * servicio de envío codifique el encabezado.
   */
  readonly remitente: string;
}

const REGALALE: Marca = { nombre: 'Regalale Bitcoin', dominio: 'regalalebitcoin.com', sufijo: '', remitente: 'Regalale Bitcoin' };

export const MARCAS: Readonly<Record<Lang, Marca>> = {
  es: REGALALE,
  it: REGALALE,
  en: { nombre: 'Gift’em Bitcoin', dominio: 'giftembitcoin.com', sufijo: '-en', remitente: "Gift'em Bitcoin" },
  pt: { nombre: 'Gift em Bitcoin', dominio: 'giftembitcoin.com', sufijo: '-pt', remitente: 'Gift em Bitcoin' },
};

/** «Nombre <mail>» con el nombre de la marca del idioma y la misma dirección configurada. */
export function remitenteDe(from: string, nombre: string | undefined): string {
  if (nombre === undefined) return from;
  const m = /<([^<>]+)>\s*$/.exec(from);
  const direccion = m?.[1] ?? from.trim();
  return `${nombre} <${direccion}>`;
}
