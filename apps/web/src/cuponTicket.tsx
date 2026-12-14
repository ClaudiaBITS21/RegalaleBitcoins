import type { ComponentChildren } from 'preact';
import { dataUrl, svgCompacto } from './content/logo.ts';
import { marcaDe } from './marca.ts';
import { useI18n } from './ui.tsx';

// El cupón dibujado como un ticket (Claudia, 25/10): lo usan el link corto del cupón (/c/K7M2P) y la
// página de propuesta para medios (/medios/CODIGO, 6/12/2026). El logo de quien lo promueve va al
// lado del de la marca (el del idioma de quien lo ve), del otro lado de una línea; nunca lo reemplaza.

export function CuponTicket({
  etiqueta,
  da,
  hasta,
  socio,
  codigoLabel,
  codigo,
}: {
  readonly etiqueta: string;
  readonly da: string;
  readonly hasta: string | null;
  /** El logo del socio (o lo que lo representa); null si no hay. */
  readonly socio: ComponentChildren;
  readonly codigoLabel: string;
  readonly codigo: string;
}) {
  const { lang, trato } = useI18n();
  const marca = marcaDe(lang, trato);
  return (
    <div class="cupon-ticket" role="group" aria-label={etiqueta}>
      <div class="cupon-ticket-cuerpo">
        <span class="cupon-ticket-etiqueta">{etiqueta}</span>
        <p class="cupon-ticket-da">{da}</p>
        {hasta !== null && <p class="cupon-ticket-hasta">{hasta}</p>}
        <div class="cupon-ticket-marcas">
          <img class="cupon-ticket-logo" src={dataUrl(svgCompacto('claro', false, marca.id))} alt={marca.nombre} />
          {socio}
        </div>
      </div>
      <div class="cupon-ticket-talon">
        <span class="cupon-ticket-codigo-label">{codigoLabel}</span>
        <strong class="cupon-ticket-codigo">{codigo}</strong>
      </div>
    </div>
  );
}
