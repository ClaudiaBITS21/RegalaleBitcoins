import { useMemo, useState } from 'preact/hooks';
import { useI18n } from './ui.tsx';

// Elegir varios países escribiendo (pedido de la responsable, 29/11): se tipea, aparecen los que
// coinciden (sin importar tildes ni mayúsculas) y se suman como etiquetas que se pueden quitar.
// Los nombres salen del navegador en el idioma de la persona (Intl.DisplayNames).

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function PaisesPicker({ all, value, onChange, label }: { all: readonly string[]; value: readonly string[]; onChange: (v: readonly string[]) => void; label: string }) {
  const { t, lang } = useI18n();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const names = useMemo(() => {
    let dn: Intl.DisplayNames | null = null;
    try {
      dn = new Intl.DisplayNames([lang], { type: 'region' });
    } catch {
      dn = null;
    }
    return new Map(all.map((c) => [c, dn?.of(c) ?? c]));
  }, [all, lang]);
  const name = (c: string) => names.get(c) ?? c;
  const q = fold(query.trim());
  const options = all
    .filter((c) => !value.includes(c) && (q === '' || fold(name(c)).includes(q) || c.toLowerCase() === q))
    .sort((a, b) => name(a).localeCompare(name(b), lang))
    .slice(0, 8);
  const add = (c: string) => {
    onChange([...value, c]);
    setQuery('');
  };
  return (
    <div class="paises-picker">
      <label class="campo">
        <span>{label}</span>
        <input
          type="text"
          role="combobox"
          aria-expanded={open && options.length > 0}
          aria-controls="paises-opciones"
          autocomplete="off"
          placeholder={t('ex.cuenta.paisesBuscar')}
          value={query}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onInput={(e) => {
            setQuery((e.currentTarget as HTMLInputElement).value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && options[0] !== undefined && query.trim() !== '') {
              e.preventDefault();
              add(options[0]);
            }
          }}
        />
      </label>
      {open && options.length > 0 && (
        <ul id="paises-opciones" class="paises-opciones" role="listbox">
          {options.map((c) => (
            <li key={c} role="option" aria-selected={false}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(c)}>
                {name(c)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {value.length > 0 && (
        <ul class="paises-elegidos" aria-label={label}>
          {[...value]
            .sort((a, b) => name(a).localeCompare(name(b), lang))
            .map((c) => (
              <li key={c}>
                <span>{name(c)}</span>
                <button type="button" aria-label={t('ex.cuenta.paisQuitar', { pais: name(c) })} onClick={() => onChange(value.filter((x) => x !== c))}>
                  ×
                </button>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
