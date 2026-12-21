/** Identificadores editoriales, no cambian los pasos de la aplicación. */
export const ESCENAS_BITIN = ["home","homeLista","entrada","bienvenida","palabras","billetera","guia","direccion","exchange","confirmar","cara","enviado","programado","opciones","regalar","personalizar","montoRegalo","listaCrear","listaInvitado","listaMonto","listaPesos"] as const;
export type EscenaBitin = typeof ESCENAS_BITIN[number];
export type BitinEscena = Exclude<EscenaBitin, 'home' | 'homeLista'>;
export interface BitinFila {
  readonly escena: EscenaBitin;
  readonly visible: boolean;
  readonly titulo: string | null;
  readonly texto: string | null;
  readonly texto_de: string | null;
}
export interface BitinConfig { readonly escenas: readonly BitinFila[] }
export const ETIQUETAS_BITIN: Readonly<Record<EscenaBitin, string>> = {
  "home": "Portada · anfitrión",
  "homeLista": "Portada · invitación a listas",
  "entrada": "Abrir · ingreso del link",
  "bienvenida": "Recibir · bienvenida del regalo",
  "palabras": "Recibir · cuatro palabras",
  "billetera": "Recibir · elegir billetera",
  "guia": "Recibir · crear billetera",
  "direccion": "Recibir · dirección",
  "exchange": "Recibir · exchange",
  "confirmar": "Recibir · confirmación",
  "cara": "Recibir · comisión alta",
  "enviado": "Recibir · enviado",
  "programado": "Recibir · programado",
  "opciones": "Recibir · qué hago ahora",
  "regalar": "Regalar · ocasión",
  "personalizar": "Regalar · personalizar",
  "montoRegalo": "Regalar · monto",
  "listaCrear": "Listas · crear",
  "listaInvitado": "Listas · invitado",
  "listaMonto": "Listas · aporte bitcoin",
  "listaPesos": "Listas · transferencia"
};
