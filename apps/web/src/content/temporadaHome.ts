// Tema de temporada de la home y de la vista previa al compartir (pedido de Rodolfo, 5/12/2026):
// Navidad hasta el 28/12 inclusive, Reyes del 29/12 al 6/1 y, desde el 7/1, la de siempre. Se
// cambia a mano con un PR en cada fecha: el build no mira el reloj, así la huella sigue siendo
// reproducible y la página prerenderizada es igual a la que arma el navegador.

export type HomeSeason = 'navidad' | 'reyes';

export const HOME_SEASON: HomeSeason | null = 'navidad';
