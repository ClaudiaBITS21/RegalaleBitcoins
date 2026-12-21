import saludo from './bitin-saludo.webp';
import camina from './bitin-camina.webp';
import saludoNavidad from './bitin-saludo-navidad.webp';
import caminaNavidad from './bitin-camina-navidad.webp';
import saludo_cumple from './guia-ocasiones/bitin-saludo-cumple.webp';
import camina_cumple from './guia-ocasiones/bitin-camina-cumple.webp';
import saludo_egresados from './guia-ocasiones/bitin-saludo-egresados.webp';
import camina_egresados from './guia-ocasiones/bitin-camina-egresados.webp';
import saludo_reyes from './guia-ocasiones/bitin-saludo-reyes.webp';
import camina_reyes from './guia-ocasiones/bitin-camina-reyes.webp';
import saludo_casamiento from './guia-ocasiones/bitin-saludo-casamiento.webp';
import camina_casamiento from './guia-ocasiones/bitin-camina-casamiento.webp';
import saludo_nacimiento from './guia-ocasiones/bitin-saludo-nacimiento.webp';
import camina_nacimiento from './guia-ocasiones/bitin-camina-nacimiento.webp';
import saludo_diapadre from './guia-ocasiones/bitin-saludo-diapadre.webp';
import camina_diapadre from './guia-ocasiones/bitin-camina-diapadre.webp';
import saludo_diamadre from './guia-ocasiones/bitin-saludo-diamadre.webp';
import camina_diamadre from './guia-ocasiones/bitin-camina-diamadre.webp';
import saludo_maestro from './guia-ocasiones/bitin-saludo-maestro.webp';
import camina_maestro from './guia-ocasiones/bitin-camina-maestro.webp';

const variantes = {
  navidad: { saludo: saludoNavidad, camina: caminaNavidad, sombrero: true },
  cumple: { saludo: saludo_cumple, camina: camina_cumple, sombrero: true },
  egresados: { saludo: saludo_egresados, camina: camina_egresados, sombrero: true },
  reyes: { saludo: saludo_reyes, camina: camina_reyes, sombrero: true },
  casamiento: { saludo: saludo_casamiento, camina: camina_casamiento, sombrero: true },
  nacimiento: { saludo: saludo_nacimiento, camina: camina_nacimiento, sombrero: false },
  diapadre: { saludo: saludo_diapadre, camina: camina_diapadre, sombrero: true },
  diamadre: { saludo: saludo_diamadre, camina: camina_diamadre, sombrero: false },
  maestro: { saludo: saludo_maestro, camina: camina_maestro, sombrero: false },
} as const;

type Variante = keyof typeof variantes;
const porOcasion: Readonly<Partial<Record<string, Variante>>> = {
  navidad: 'navidad',
  cumple: 'cumple', quince: 'cumple', dianino: 'cumple',
  egresados: 'egresados', graduacion: 'egresados', recibido: 'egresados',
  reyes: 'reyes', casamiento: 'casamiento', aniversario: 'casamiento',
  nacimiento: 'nacimiento', babyshower: 'nacimiento', bautismo: 'nacimiento',
  diapadre: 'diapadre',
  diamadre: 'diamadre', gracias: 'diamadre', sanvalentin: 'diamadre',
  maestro: 'maestro',
};

/** Ilustraciones completas por ocasión y pose: sin capas de accesorios superpuestas. */
export function BitinDibujo({ ocasion, pose = 'saludo' }: { ocasion?: string | undefined; pose?: 'saludo' | 'camina' }) {
  const clave = ocasion && Object.prototype.hasOwnProperty.call(porOcasion, ocasion) ? porOcasion[ocasion] : undefined;
  const variante = clave ? variantes[clave] : undefined;
  const asset = variante?.[pose] ?? (pose === 'saludo' ? saludo : camina);
  const alta = variante?.sombrero ?? false;
  return <image data-bitin-asset="true" href={asset} x="0" y={alta ? 0 : 34} width="180" height={alta ? 210 : 174} preserveAspectRatio="xMidYMax meet" />;
}

export function BitinFigura({ ocasion, pose, className }: { ocasion?: string | undefined; pose: 'saludo' | 'camina'; className?: string }) {
  return <svg class={className} viewBox="0 0 180 210" width="180" height="210" aria-hidden="true" focusable="false"><BitinDibujo ocasion={ocasion} pose={pose}/></svg>;
}
