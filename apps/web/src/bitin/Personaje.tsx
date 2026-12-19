import saludo from './bitin-saludo.webp';
import camina from './bitin-camina.webp';
import saludoNavidad from './bitin-saludo-navidad.webp';
import caminaNavidad from './bitin-camina-navidad.webp';

const T = '#1a1530';
const R = '#e2483d';
const O = '#ff8a1f';
const Y = '#ffd23f';
const stroke = { stroke: T, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

/** La misma silueta y zapatos de Bitín, con accesorios según la ocasión. */
export function AccesoriosBitin({ ocasion }: { ocasion?: string | undefined }) {
  switch (ocasion) {
    case 'cumple': case 'quince': case 'dianino':
      return <g {...stroke}><path d="M34 43 L67 4 L90 44 Z" fill={R}/><path d="M47 29 L79 27" stroke={Y} stroke-width="5"/><circle cx="67" cy="5" r="6" fill={Y}/></g>;
    case 'egresados': case 'graduacion': case 'recibido': case 'maestro':
      return <g {...stroke}><path d="M34 28 L68 41 L100 28 V43 Q68 57 34 43 Z" fill={T}/><path d="M16 24 L68 4 L119 24 L68 44 Z" fill={T}/><path d="M118 25 V52" fill="none" stroke={Y}/><circle cx="118" cy="55" r="4" fill={Y}/></g>;
    case 'reyes':
      return <g {...stroke}><path d="M28 16 L48 28 L68 4 L87 28 L108 16 L101 48 L35 48 Z" fill={Y}/><circle cx="68" cy="32" r="5" fill={R}/></g>;
    case 'casamiento': case 'aniversario':
      return <g {...stroke}><rect x="39" y="7" width="55" height="34" rx="6" fill={T}/><rect x="39" y="30" width="55" height="10" fill={R}/><rect x="26" y="39" width="82" height="10" rx="5" fill={T}/><path d="M143 117 C128 108 127 91 138 92 Q145 92 149 101 Q156 88 164 94 C180 104 161 119 149 125 Z" fill={R}/></g>;
    case 'nacimiento': case 'babyshower': case 'bautismo':
      return <g {...stroke}><path d="M131 114 Q130 101 144 99 Q155 94 170 103 L175 133 Q154 147 137 137 Z" fill="#fff1df"/><circle cx="151" cy="108" r="12" fill="#ffdbad"/><path d="M148 110 Q152 114 155 110 M143 120 L171 134 M166 120 L140 135" fill="none"/></g>;
    case 'diapadre': 
      return <g {...stroke}><path d="M32 38 Q37 11 64 11 Q91 11 101 37 Z" fill="#4cc9f0"/><path d="M28 38 Q66 31 117 39 Q109 49 29 46 Z" fill="#4cc9f0"/></g>;
    case 'diamadre': case 'gracias': case 'sanvalentin':
      return <g {...stroke}><path d="M149 130 L157 89 M149 130 L137 105 M149 130 L169 104" stroke="#307f55"/><circle cx="157" cy="88" r="10" fill={R}/><circle cx="137" cy="102" r="8" fill="#ff5d8f"/><circle cx="169" cy="102" r="8" fill={Y}/><path d="M135 113 L165 113 L150 143 Z" fill="#fff1df"/></g>;
    default: return null;
  }
}

/** Para arte de tarjeta y para la guía; no recibe información sensible. */
export function BitinDibujo({ ocasion, pose = 'saludo' }: { ocasion?: string | undefined; pose?: 'saludo' | 'camina' }) {
  // En Navidad usamos una ilustración completa: el gorro está dibujado sobre Bitín, no superpuesto.
  if (ocasion === 'navidad') return <image data-bitin-asset="true" href={pose === 'saludo' ? saludoNavidad : caminaNavidad} x="0" y="0" width="180" height="210" preserveAspectRatio="xMidYMid meet" />;
  return <g><image data-bitin-asset="true" href={pose === 'saludo' ? saludo : camina} x="0" y="34" width="180" height="174" preserveAspectRatio="xMidYMid meet" /><AccesoriosBitin ocasion={ocasion}/></g>;
}
export function BitinFigura({ ocasion, pose, className }: { ocasion?: string | undefined; pose: 'saludo' | 'camina'; className?: string }) {
  return <svg class={className} viewBox="0 0 180 210" width="180" height="210" aria-hidden="true" focusable="false"><BitinDibujo ocasion={ocasion} pose={pose}/></svg>;
}
