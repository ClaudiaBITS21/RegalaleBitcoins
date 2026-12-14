// «Cupón para un medio» (handoff 14/12/2026): el código que se propone a partir del nombre del
// medio. Va en /medios/CODIGO, así que sigue su formato: mayúsculas, solo letras y números, sin
// acentos, hasta 20 (la hoja avisa si quedan menos de 4).

export const codigoDeNombre = (nombre: string): string =>
  nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 20);
