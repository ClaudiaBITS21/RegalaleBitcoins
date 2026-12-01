// Los ids de los regalos de la cuenta abierta en este navegador (handoff 1/12/2026, franja para
// quien regaló). Los regalos ya abiertos salen de la cuenta por privacidad (etapa D): el servidor
// no sabe de quién son, así que el panel los anota acá cuando abre la lista cifrada. Solo ids,
// solo en este navegador, y se borran al salir de la cuenta.

const KEY = 'regalale.mios';

function read(): Set<string> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function rememberMine(ids: readonly string[]): void {
  if (ids.length === 0) return;
  const all = read();
  for (const id of ids) all.add(id);
  try {
    localStorage.setItem(KEY, JSON.stringify([...all]));
  } catch {
    // Sin almacenamiento: la franja se ve solo con los regalos que siguen en la cuenta.
  }
}

export function isRememberedMine(id: string): boolean {
  return read().has(id);
}

export function forgetMine(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nada que borrar.
  }
}
