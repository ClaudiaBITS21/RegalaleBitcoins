import { useBitinPreference } from '../bitin/preferencia.ts';
import camina from '../bitin/bitin-camina.webp';
import saludo from '../bitin/bitin-saludo.webp';
import type { Key } from '../i18n/index.ts';
import { useI18n } from '../ui.tsx';

/**
 * Bitín, el anfitrión de quien recibe (handoff GPT 15/12/2026, pedido de Rodolfo): de pie, al
 * costado de un globo que explica por qué importa el paso, sin repetir lo que ya dice la
 * pantalla. Es solo presentación: no ve el regalo, ni las palabras, ni la dirección, y no cambia
 * ninguna validación. La guía usa el 2D Confeti; la portada usa el 3D.
 */
export type BitinEscena = 'entrada' | 'bienvenida' | 'palabras' | 'billetera' | 'guia' | 'direccion' | 'exchange' | 'confirmar' | 'cara' | 'enviado' | 'programado' | 'opciones' | 'regalar' | 'personalizar' | 'listaInvitado' | 'listaMonto' | 'listaPesos' | 'montoRegalo' | 'listaCrear';

// Saluda al recibir y al terminar; camina mientras acompaña los pasos.
const POSE: Record<BitinEscena, 'saludo' | 'camina'> = {
  entrada: 'saludo',
  bienvenida: 'saludo',
  palabras: 'camina',
  billetera: 'camina',
  guia: 'camina',
  direccion: 'camina',
  exchange: 'camina',
  confirmar: 'camina',
  cara: 'camina',
  enviado: 'saludo',
  programado: 'camina',
  opciones: 'saludo',
  regalar: 'saludo',
  personalizar: 'camina',
  listaInvitado: 'saludo',
  listaMonto: 'camina',
  listaPesos: 'camina',
  montoRegalo: 'camina',
  listaCrear: 'saludo',
};

/** `de`: quién regaló (de la tarjeta). En la bienvenida y en las palabras, Bitín lo nombra; si es anónimo, «alguien que te quiere». */
export function Bitin({ escena, onOcultar, de }: { readonly escena: BitinEscena; readonly onOcultar?: () => void; readonly de?: string | null }) {
  const { t } = useI18n();
  const { oculto, setOculto } = useBitinPreference();
  if (oculto) return null;
  const pose = POSE[escena];
  return (
    <aside class={`bitin bitin-${escena}`} aria-label="Bitín">
      <div class="bitin-fila">
        <img class={`bitin-figura bitin-${pose}`} src={pose === 'saludo' ? saludo : camina} alt="" width={pose === 'saludo' ? 318 : 300} height={360} decoding="async" />
        <div class="bitin-globo">
          <strong>{t(`bitin.${escena}.titulo` as Key)}</strong>
          <p>{(escena === 'bienvenida' || escena === 'palabras') && de ? t(`bitin.${escena}.textoDe` as Key, { de }) : t(`bitin.${escena}.texto` as Key)}</p>
        </div>
      </div>
      <div class="bitin-preferencias">
        {onOcultar !== undefined && (
          <button type="button" class="boton-texto bitin-alternar" onClick={onOcultar}>
            {t('bitin.ocultar')}
          </button>
        )}
        <button type="button" class="boton-texto bitin-alternar" onClick={() => setOculto(true)}>
          {t('bitin.ocultarSiempre')}
        </button>
      </div>
    </aside>
  );
}

/** Con Bitín oculto (o en modo directo), un acceso chico para volver a verlo. */
export function BitinVolver({ onMostrar }: { readonly onMostrar: () => void }) {
  const { t } = useI18n();
  const { oculto } = useBitinPreference();
  if (oculto) return null;
  return (
    <button type="button" class="boton-texto bitin-volver" onClick={onMostrar}>
      <img src={saludo} alt="" width={27} height={30} />
      {t('bitin.mostrar')}
    </button>
  );
}
