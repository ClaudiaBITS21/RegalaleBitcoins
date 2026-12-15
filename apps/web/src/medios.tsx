import { useEffect, useState } from 'preact/hooks';
import { api, type CouponCredits } from './api.ts';
import { PRODUCT_NAME } from './comprar.tsx';
import { couponDescription } from './cuponTexto.ts';
import { CuponTicket } from './cuponTicket.tsx';
import type { Key } from './i18n/index.ts';
import { marcaDe } from './marca.ts';
import { localizeHref } from './rutas.ts';
import { Button, SiteFooter, SiteHeader, useI18n } from './ui.tsx';

// Propuesta para medios (/medios/CODIGO, encargo del 6/12/2026): la página que Rodo le manda a
// podcasts, canales y medios. Textos y orden aprobados por la responsable; la forma, la del sitio.
// No se indexa ni va al menú; abrirla no cuenta como visita ni fija el origen (quien la abre es el
// medio, no su audiencia). Con el código de un cupón que existe, sus datos reales; si no, la oferta
// estándar. «Probar con mi logo» es solo una vista previa en este navegador: la imagen no se sube.

/**
 * La oferta estándar, mientras el cupón del medio no exista. Desde el 14/12/2026 la edita un admin
 * en /cupones y vale por días desde que se crea el cupón; esta es la de entrada (1 Lista, 50
 * cuentas, 30 días) hasta que llega la del servidor.
 */
const DIA = 86_400_000;
const estandar = (o: { descuento: number | null; productos: readonly string[]; da: CouponCredits | null; maxUsos: number; dias: number }) => ({
  descuento: o.descuento,
  productos: o.productos,
  da: o.da ?? (o.descuento === null ? { regalos: null, listas: 1, ocasiones: [] } : null),
  maxUsos: o.maxUsos,
  hasta: new Date(Date.now() + o.dias * DIA).toISOString(),
});
const ESTANDAR = estandar({ descuento: null, productos: [], da: null, maxUsos: 50, dias: 30 });
const SITIO = 'regalalebitcoin.com';
const POR_QUE = ['w-7', 'w-8', 'w-1', 'w-2', 'w-3', 'w-4', 'w-5', 'w-6'] as const;
const TRAYECTO = ['i-1', 'i-2', 'i-3', 'i-4'] as const;

interface Datos {
  readonly codigo: string | null;
  readonly corto: string | null;
  readonly descuento: number | null;
  readonly productos: readonly string[];
  readonly da: CouponCredits | null;
  readonly maxUsos: number;
  readonly hasta: string;
  readonly conLogo: boolean;
}

/** El código del medio en la dirección: 4 a 20 letras y números, en mayúsculas. */
export function mediaCode(pathname: string): string | null {
  const m = /^\/medios\/([A-Za-z0-9]{4,20})\/?$/.exec(pathname);
  return m?.[1]?.toUpperCase() ?? null;
}

function Check() {
  return (
    <svg class="custodia-marca" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  );
}

export function MediaPage({ testnet, code }: { readonly testnet: boolean; readonly code: string | null }) {
  const { t, lang } = useI18n();
  const m = (k: string, vars?: Readonly<Record<string, string | number>>) => t(`medios.${k}` as Key, vars);
  const [datos, setDatos] = useState<Datos>({ codigo: code, corto: null, ...ESTANDAR, conLogo: false });
  const [logo, setLogo] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    let vale = true;
    void (async () => {
      // La oferta estándar del momento: la que se muestra si el medio todavía no tiene cupón.
      const std = await api.mediaOffer().then(estandar, () => ESTANDAR);
      if (vale) setDatos((d) => (d.corto === null ? { ...d, ...std } : d));
      if (code === null) return;
      const k = await api.mediaCoupon(code).catch(() => null);
      // Si no existe (o no está activo): la oferta estándar, con el código del medio.
      if (vale && k !== null) setDatos({ codigo: k.codigo, corto: k.corto, descuento: k.descuento, productos: k.productos, da: k.da, maxUsos: k.maxUsos, hasta: k.hasta ?? std.hasta, conLogo: k.conLogo });
    })();
    return () => {
      vale = false;
    };
  }, [code]);

  // Los cupones vencen a la medianoche de la Argentina: el último día que valen, en esa hora.
  const ultimoDia = new Date(new Date(datos.hasta).getTime() - 1);
  const fecha = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lang, { ...o, timeZone: 'America/Argentina/Buenos_Aires' }).format(ultimoDia);
  const fechaLarga = fecha({ day: 'numeric', month: 'long', year: 'numeric' });
  const fechaCorta = lang === 'en' ? fechaLarga : fecha({ day: 'numeric', month: 'numeric', year: 'numeric' });
  // Lo que da, con las mismas palabras que la imagen del cupón creado en el admin (Rodolfo, 14/12/2026).
  const descripcion = couponDescription(t, lang, datos, (id) => {
    const key = PRODUCT_NAME[id];
    return key === undefined ? id : t(key);
  });
  const que = descripcion.charAt(0).toLocaleLowerCase(lang) + descripcion.slice(1);
  const codigo = datos.codigo ?? m('ejemplo');
  // El link que cuenta es el del cupón: /c/ con su código corto. Hasta que exista, el de la invitación.
  const link = datos.corto !== null ? `${SITIO}/c/${datos.corto}` : `${SITIO}/invitacion/${codigo}`;
  const href = (path: string) => localizeHref(path, lang);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(`https://${link}`);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 1800);
    } catch {
      // Sin portapapeles: el link queda a la vista para copiarlo a mano.
    }
  };

  const socio =
    logo !== null ? (
      <img class="cupon-ticket-socio" src={logo} alt="" />
    ) : datos.conLogo && datos.corto !== null ? (
      <img class="cupon-ticket-socio" src={`/api/c/${datos.corto}/logo.png`} alt="" />
    ) : (
      <span class="cupon-ticket-socio medios-logo-vacio">{m('t-logo')}</span>
    );

  return (
    <div class="pagina pagina-home pagina-porque pagina-custodia pagina-medios">
      {testnet && (
        <p class="aviso-red" role="note">
          {t('red.prueba')}
        </p>
      )}
      <section class="porque-hero">
        <div class="hero-contenido">
          <SiteHeader onOrange />
          <div class="porque-hero-texto">
            <p class="kicker kicker-tinta">{m('ceja')}</p>
            <h1>{m('h1')}</h1>
            <p class="bajada">{m('bajada')}</p>
            <p>
              <a class="medios-mas" href={href('/comparativa')}>
                {m('b-l')}
              </a>
            </p>
            <p class="medios-tucodigo">
              <span>{m('tucodigo')}</span> <strong>{codigo}</strong>
            </p>
          </div>
        </div>
      </section>

      <main class="home-secciones medios">
        <section class="seccion" aria-labelledby="medios-q">
          <h2 id="medios-q">{m('q-h')}</h2>
          <p class="medios-texto">{m('q-p')}</p>
        </section>

        <section class="seccion" aria-labelledby="medios-w">
          <h2 id="medios-w">{m('w-h')}</h2>
          <article class="custodia-lista custodia-lista-si">
            <ul>
              {POR_QUE.map((k) => (
                <li key={k}>
                  <Check />
                  <span>
                    <strong>{m(`${k}t`)}</strong> {m(k)}
                    {k === 'w-3' && (
                      <>
                        {' '}
                        <a class="medios-mas" href={href('/sin-custodia')}>
                          {m('w-3l')}
                        </a>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </article>
          <p>
            <a class="medios-mas" href={href('/por-que')}>
              {m('w-l')}
            </a>
          </p>
        </section>

        <section class="seccion" aria-labelledby="medios-v">
          <h2 id="medios-v">{m('v-h')}</h2>
          <p class="medios-texto">{m('v-p')}</p>
          <p class="texto-suave medios-texto">{m('v-n')}</p>
        </section>

        <section class="seccion" aria-labelledby="medios-a">
          <h2 id="medios-a">{m('a-h')}</h2>
          <p class="medios-texto">{m('a-p', { que })}</p>
          <div class="medios-cupon">
            <CuponTicket etiqueta={m('t-pill')} da={descripcion} hasta={m('t-meta', { fecha: fechaCorta })} socio={socio} codigoLabel={t('cupon.codigo')} codigo={codigo} />
          </div>
          {/* Si el cupón ya tiene el logo del medio, no hace falta probar con uno. */}
          {!datos.conLogo && (
            <div class="medios-subir">
              {/* Vista previa local: la imagen queda en este navegador, no se sube. */}
              <label class="boton boton-contorno">
                {m('subir')}
                <input
                  type="file"
                  class="visualmente-oculto"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => {
                    const input = e.currentTarget as HTMLInputElement;
                    const file = input.files?.[0];
                    input.value = '';
                    if (file === undefined || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return;
                    const reader = new FileReader();
                    reader.onload = () => typeof reader.result === 'string' && setLogo(reader.result);
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
              <small class="texto-suave">{m('subir-n')}</small>
            </div>
          )}
          {/* Cuántos cupos tiene el cupón (el total, no los que quedan), destacado como número (handoff 14/12/2026). */}
          <div class="medios-cupos">
            <p class="medios-cupos-n">
              <strong>{new Intl.NumberFormat(lang).format(datos.maxUsos)}</strong> <span>{m(datos.maxUsos === 1 ? 'cupos-1' : 'cupos-n')}</span>
            </p>
            <p class="medios-texto">{m('cupos-p', { fecha: fechaLarga })}</p>
          </div>
        </section>

        <section class="seccion" aria-labelledby="medios-l">
          <h2 id="medios-l">{m('l-h')}</h2>
          <p class="medios-texto">{m('l-p')}</p>
          <div class="medios-link">
            <code class="mono">{link}</code>
            <Button kind="contorno" onClick={() => void copiar()}>
              {m(copiado ? 'copiado' : 'copiar')}
            </Button>
          </div>
          <div class="caja medios-episodio">
            <span class="medios-episodio-et">{m('e-et')}</span>
            <p>
              {m('e-1')} <u>{link}</u> {m('e-2')}
            </p>
          </div>
        </section>

        <section class="seccion" aria-labelledby="medios-p">
          <h2 id="medios-p">{m('p-h')}</h2>
          <ol class="medios-pedidos">
            {(['p-1', 'p-2', 'p-3'] as const).map((k) => (
              <li key={k}>{m(k)}</li>
            ))}
          </ol>
        </section>

        <section class="seccion" aria-labelledby="medios-i">
          <h2 id="medios-i">{m('i-h')}</h2>
          <p class="medios-texto">{m('i-p')}</p>
          <ol class="medios-trayecto">
            {TRAYECTO.map((k) => (
              <li key={k}>
                <strong>{m(`${k}a`)}</strong>
                <span>
                  {m(k)}
                  {k === 'i-2' && (
                    <>
                      {' '}
                      <a class="medios-mas" href={href('/por-que#historia')}>
                        {m('i-2l')}
                      </a>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ol>
          <p class="medios-texto">{m('i-c')}</p>
        </section>

        <section class="seccion" aria-labelledby="medios-m">
          <h2 id="medios-m">{m('m-h')}</h2>
          <p class="medios-texto">{m('m-p')}</p>
          <p>
            <a class="medios-mas" href={href('/privacidad')}>
              {m('m-l')}
            </a>
          </p>
        </section>

        <section class="porque-cta">
          <h2>{m('c-h')}</h2>
          <p>{m('c-p')}</p>
          <p>
            {m('c-f')} · <a href={href('/')}>{marcaDe(lang).dominio}</a>
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
