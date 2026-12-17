import { useEffect, useState } from 'preact/hooks';

const KEY = 'regalale:bitin:hidden';
const EVENT = 'regalale:bitin:change';
let memory = false;
let storageFailed = false;

function read(): boolean {
  if (typeof window === 'undefined') return false;
  if (storageFailed) return memory;
  try { return window.localStorage.getItem(KEY) === '1'; }
  catch { return memory; }
}

/** Una preferencia del navegador, sin cuenta ni datos del regalo. */
export function useBitinPreference() {
  const [oculto, setState] = useState(false);
  useEffect(() => {
    const refresh = () => setState(read());
    refresh();
    window.addEventListener(EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  function setOculto(value: boolean) {
    memory = value;
    try { window.localStorage.setItem(KEY, value ? '1' : '0'); storageFailed = false; } catch { storageFailed = true; }
    setState(value);
    window.dispatchEvent(new Event(EVENT));
  }
  return { oculto, setOculto };
}
