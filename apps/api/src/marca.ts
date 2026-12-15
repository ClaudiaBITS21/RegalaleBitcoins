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
  /**
   * La dirección del remitente en ese idioma (pedido de Rodolfo, 15/12/2026), con respuestas a la
   * dirección configurada (`MAIL_FROM`, hola@regalalebitcoin.com): giftembitcoin.com no recibe
   * correo. Sin dirección propia (castellano), el remitente es el configurado tal cual.
   */
  readonly direccion?: string;
}

const REGALALE: Marca = { nombre: 'Regalale Bitcoin', dominio: 'regalalebitcoin.com', sufijo: '', remitente: 'Regalale Bitcoin' };

export const MARCAS: Readonly<Record<Lang, Marca>> = {
  es: REGALALE,
  it: { ...REGALALE, direccion: 'ciao@regalalebitcoin.com' },
  en: { nombre: 'Gift’em Bitcoin', dominio: 'giftembitcoin.com', sufijo: '-en', remitente: "Gift'em Bitcoin", direccion: 'hello@giftembitcoin.com' },
  pt: { nombre: 'Gift em Bitcoin', dominio: 'giftembitcoin.com', sufijo: '-pt', remitente: 'Gift em Bitcoin', direccion: 'ola@giftembitcoin.com' },
};

/** El dominio con el que está configurado el envío en producción (MAIL_FROM). */
const DOMINIO_ENVIO = 'regalalebitcoin.com';

export interface Remitente {
  readonly from: string;
  readonly replyTo?: string;
}

/**
 * El remitente de un mail en el idioma dado. Con el remitente de producción (una dirección de
 * regalalebitcoin.com), los idiomas con dirección propia salen desde ella, con el nombre de su marca
 * y respuestas a la dirección configurada. Con otro remitente (desarrollo, onboarding@resend.dev)
 * solo cambia el nombre: esas direcciones no se pueden usar desde otra cuenta de Resend.
 */
export function remitenteDe(from: string, lang: Lang | undefined): Remitente {
  if (lang === undefined) return { from };
  const marca = MARCAS[lang];
  const m = /<([^<>]+)>\s*$/.exec(from);
  const configurada = (m?.[1] ?? from).trim();
  if (marca.direccion === undefined) return marca.sufijo === '' ? { from } : { from: `${marca.remitente} <${configurada}>` };
  if (!configurada.toLowerCase().endsWith(`@${DOMINIO_ENVIO}`)) return { from: `${marca.remitente} <${configurada}>` };
  return { from: `${marca.remitente} <${marca.direccion}>`, replyTo: configurada };
}
