import type { OccasionKey } from './occasions.ts';
import { type Country, upcomingOccasion } from './temporada.ts';

// Las dos portadas con arte y textos propios conservan sus ventanas originales.
// Para las demás fechas, mostramos la portada normal con el acceso a la ocasión
// solamente en los siete días anteriores (inclusive el mismo día).
// Fecha local y país inyectados: sin reloj en el build ni servicios de geolocalización.
export type HomeSeason = 'navidad' | 'reyes';

export function homeOccasion(date: Date, country: Country): OccasionKey | null {
  const month = date.getMonth();
  const day = date.getDate();
  if (month === 11 && day >= 5 && day <= 28) return 'navidad';
  if (upcomingOccasion(date, country, 8, 'reyes') !== null) return 'reyes';
  return upcomingOccasion(date, country, 7)?.key ?? null;
}
