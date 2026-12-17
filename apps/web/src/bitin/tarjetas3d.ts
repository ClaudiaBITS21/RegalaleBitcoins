import { isOccasion, type OccasionKey } from '../content/occasions.ts';
import cumple from './tarjetas-3d/cumple.webp';
import bautismo from './tarjetas-3d/bautismo.webp';
import navidad from './tarjetas-3d/navidad.webp';
import casamiento from './tarjetas-3d/casamiento.webp';
import babyshower from './tarjetas-3d/babyshower.webp';
import porque from './tarjetas-3d/porque.webp';
import nacimiento from './tarjetas-3d/nacimiento.webp';
import comunion from './tarjetas-3d/comunion.webp';
import mitzva from './tarjetas-3d/mitzva.webp';
import quince from './tarjetas-3d/quince.webp';
import egresados from './tarjetas-3d/egresados.webp';
import recibido from './tarjetas-3d/recibido.webp';
import aniversario from './tarjetas-3d/aniversario.webp';
import jubilacion from './tarjetas-3d/jubilacion.webp';
import casanueva from './tarjetas-3d/casanueva.webp';
import reyes from './tarjetas-3d/reyes.webp';
import anionuevo from './tarjetas-3d/anionuevo.webp';
import sanvalentin from './tarjetas-3d/sanvalentin.webp';
import pascuas from './tarjetas-3d/pascuas.webp';
import diamadre from './tarjetas-3d/diamadre.webp';
import diapadre from './tarjetas-3d/diapadre.webp';
import dianino from './tarjetas-3d/dianino.webp';
import amigo from './tarjetas-3d/amigo.webp';
import abuelos from './tarjetas-3d/abuelos.webp';
import maestro from './tarjetas-3d/maestro.webp';
import pizzaday from './tarjetas-3d/pizzaday.webp';
import genesis from './tarjetas-3d/genesis.webp';
import whitepaper from './tarjetas-3d/whitepaper.webp';
import halving from './tarjetas-3d/halving.webp';
import trabajo from './tarjetas-3d/trabajo.webp';
import gracias from './tarjetas-3d/gracias.webp';
import mejorate from './tarjetas-3d/mejorate.webp';
import graduacion from './tarjetas-3d/graduacion.webp';
import otra from './tarjetas-3d/otra.webp';

/** Una escena 3D por ocasión, de la colección aprobada por Rodolfo (17/12/2026). */
const ART: Readonly<Record<OccasionKey, string>> = {
  cumple, bautismo, navidad, casamiento, babyshower, porque, nacimiento, comunion, mitzva, quince, egresados, recibido, aniversario, jubilacion, casanueva, reyes, anionuevo, sanvalentin, pascuas, diamadre, diapadre, dianino, amigo, abuelos, maestro, pizzaday, genesis, whitepaper, halving, trabajo, gracias, mejorate, graduacion, otra,
};

export function arteBitin3D(ocasion: string): string {
  return ART[isOccasion(ocasion) ? ocasion : 'otra'];
}
