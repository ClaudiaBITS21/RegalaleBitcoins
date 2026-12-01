import type { VentaVariante } from './exchange.ts';
import { useI18n } from './ui.tsx';

// El exchange en «Vendelos» (handoff 1/12/2026, punto 4). Se ve como la franja y el bloque de
// «¿No tenés bitcoin?»: mismo logo, mismo nombre y la misma descripción. Lo usan la sección real y
// la vista previa del panel del exchange (nunca una copia). Sin «patrocinado»: en el espacio pago
// recomienda quien regala, y solo si lo eligió.

export function VenderExchange({
  variante,
  nombre,
  logo,
  link,
  de,
}: {
  readonly variante: VentaVariante;
  readonly nombre: string;
  readonly logo: string | null;
  /** null en la vista previa del panel: el botón se ve pero no lleva a ningún lado. */
  readonly link: string | null;
  readonly de: string | null;
}) {
  const { t } = useI18n();
  const name = (de ?? '').trim();
  const vars = { exchange: nombre, de: name };
  let texto;
  let nota: string | null = null;
  if (variante === 'invita') {
    texto = <p>{t('exchange.franja', vars)}</p>;
  } else if (variante === 'si') {
    texto = (
      <p>
        <strong>{t(name === '' ? 'ex.vender.siAnonimo' : 'ex.vender.si', vars)}</strong> {t('ex.vender.siResto', vars)}
      </p>
    );
    nota = t(name === '' ? 'ex.vender.notaAnonimo' : 'ex.vender.nota', vars);
  } else {
    texto = (
      <p>
        <strong>{t('ex.vender.no', vars)}</strong> {t('ex.vender.noResto', vars)}
      </p>
    );
  }
  const boton = t('ex.vender.boton', vars);
  return (
    <div class="caja exchange-comprar exchange-vender">
      {logo !== null && <img class="exchange-logo" src={logo} alt="" />}
      {texto}
      {link === null ? (
        <span class="boton boton-primario">{boton}</span>
      ) : (
        <a class="boton boton-primario" href={link} target="_blank" rel="noopener noreferrer">
          {boton}
        </a>
      )}
      {nota !== null && <p class="texto-suave que-nota">{nota}</p>}
    </div>
  );
}

/** La pregunta a quien regala (punto 5): obligatoria, sin opción elegida de entrada. */
export function PreguntaRecomendar({ nombre, value, onChange }: { readonly nombre: string; readonly value: boolean | null; readonly onChange?: (v: boolean) => void }) {
  const { t } = useI18n();
  const vars = { exchange: nombre };
  const opcion = (v: boolean) => (
    <label class="casilla">
      <input type="radio" name="recomendar" checked={value === v} disabled={onChange === undefined} onChange={() => onChange?.(v)} />
      <span>
        <strong>{t(v ? 'ex.pregunta.siEt' : 'ex.pregunta.noEt')}</strong> {t(v ? 'ex.pregunta.si' : 'ex.pregunta.no', vars)}
      </span>
    </label>
  );
  return (
    <fieldset class="pregunta-recomendar">
      <legend>
        <strong>{t('ex.pregunta.titulo', vars)}</strong>
      </legend>
      {opcion(true)}
      {opcion(false)}
    </fieldset>
  );
}
