import { useEffect, useState } from 'preact/hooks';
import { signIn } from '../account.ts';
import { ApiFailure, api, type AdminCoupon, type AdminCouponBatch, type CouponCredits, type MediaOffer } from '../api.ts';
import { PRODUCT_NAME } from '../comprar.tsx';
import { occasionLabel } from '../content/occasions.ts';
import { formatSats } from '../format.ts';
import { translate, type UiLang } from '../i18n/index.ts';
import { browserTrato } from '../i18n/trato.ts';
import { couponImage } from '../cuponImagen.ts';
import { creditsParts, joinAnd } from '../cuponTexto.ts';
import { type PreparedLogo, prepareLogo } from '../cuponLogo.ts';
import { codigoDeNombre } from './medioCodigo.ts';

// Cupones (handoff 2026-10-21, «cupones»): página aparte, instalable en el celular como «Cupones»
// (cupones.html con su propio manifest). Solo admins. Herramienta interna: solo en castellano. El
// diseño sigue el prototipo de Cowork: tickets en 2 columnas o una lista, filtros, compartir,
// copiar, pausar. Crear, pausar o reactivar pide la passkey (el servidor lo exige).
// Además (Claudia, 21/10): cupones para un mail y lotes (N códigos sueltos o uno por cada mail de
// un CSV), cada código con su link de invitación; el lote se baja como CSV para mandarlo.

type Clave = 'vigentes' | 'pausados' | 'vencidos' | 'agotados';
/** «Medios» (14/12/2026): los cupones que tienen el nombre de quien los promueve. */
type Filtro = Clave | 'todos' | 'medios';
type Vista = 'cupones' | 'lista';

const PLANES = ['pack10', 'pack10_lista', 'anual', 'fundador'] as const;
const OCASIONES = ['navidad', 'reyes', 'dianino', 'cumple', 'bautismo', 'casamiento', 'babyshower', 'diamadre', 'diapadre'] as const;
const OCASIONES_Y_CUALQUIERA = ['', ...OCASIONES] as const;
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const VISTA_KEY = 'cupones-vista';
const IDIOMA_KEY = 'cupones-idioma';
/**
 * En qué idioma se comparte un cupón (Claudia, 04/11/2026): el mensaje, el link (?l=…, que abre la
 * página en ese idioma) y la imagen de la vista previa. En castellano, con vos o con tú.
 */
export type IdiomaCupon = 'es-vos' | 'es-tu' | 'en' | 'pt' | 'it';
const IDIOMAS: ReadonlyArray<{ id: IdiomaCupon; texto: string; titulo: string }> = [
  { id: 'es-vos', texto: 'ES vos', titulo: 'Acá tenés un cupón…' },
  { id: 'es-tu', texto: 'ES tú', titulo: 'Aquí tienes un cupón…' },
  { id: 'en', texto: 'EN', titulo: 'Here is a coupon…' },
  { id: 'pt', texto: 'PT', titulo: 'Aqui está um cupom…' },
  { id: 'it', texto: 'IT', titulo: 'Ecco un coupon…' },
];
const langDe = (i: IdiomaCupon): UiLang => (i === 'es-vos' || i === 'es-tu' ? 'es' : i);
/** En todo texto, la dirección del sitio es siempre esta (CLAUDE.md). */
const SITIO = 'https://regalalebitcoin.com';
export const linkInvitacion = (codigo: string) => `${SITIO}/invitacion/${codigo}`;
const sufijoIdioma = (idioma: IdiomaCupon) => (idioma === 'es-vos' ? '' : `?l=${idioma}`);
/** La propuesta para un medio (/medios/CODIGO), en el idioma elegido. */
export const linkPropuesta = (codigo: string, idioma: IdiomaCupon = 'es-vos') => `${SITIO}/medios/${codigo}${sufijoIdioma(idioma)}`;
export const linkCorto = (corto: string, idioma: IdiomaCupon = 'es-vos') => `${SITIO}/c/${corto}${idioma === 'es-vos' ? '' : `?l=${idioma === 'es-tu' ? 'es-tu' : idioma}`}`;

/** Celda de CSV: entre comillas si hace falta y sin fórmulas (una celda que empieza con = + - @). */
const celda = (v: string) => {
  const s = /^[=+\-@]/.test(v) ? `'${v}` : v;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
function bajarCsv(nombre: string, filas: ReadonlyArray<{ codigo: string; email: string | null; usado?: boolean }>) {
  const lineas = ['email,codigo,link,usado', ...filas.map((f) => [f.email ?? '', f.codigo, linkInvitacion(f.codigo), f.usado === true ? 'si' : 'no'].map(celda).join(','))];
  const url = URL.createObjectURL(new Blob([`${lineas.join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `cupones-${nombre.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'lote'}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Los mails de un CSV o de un texto pegado: cualquier cosa con forma de mail, sin repetir. */
export function mailsDe(texto: string): string[] {
  const encontrados = texto.toLowerCase().match(/[^\s@,;<>"'()]+@[^\s@,;<>"'()]+\.[a-z]{2,}/g) ?? [];
  return [...new Set(encontrados)];
}

export function estadoLote(l: AdminCouponBatch): { clave: Clave; texto: string; activo?: true } {
  const now = Date.now();
  if (l.hasta !== null && new Date(l.hasta).getTime() <= now) return { clave: 'vencidos', texto: 'Vencido' };
  if (l.usados >= l.total) return { clave: 'agotados', texto: 'Agotado' };
  if (l.activos === 0) return { clave: 'pausados', texto: 'Pausado' };
  if (l.desde !== null && new Date(l.desde).getTime() > now) return { clave: 'vigentes', texto: `Empieza el ${fechaCorta(l.desde)}` };
  return { clave: 'vigentes', texto: 'Activo', activo: true };
}

export const nombrePlan = (id: string) => {
  const key = PRODUCT_NAME[id];
  return key === undefined ? id : translate('es', key);
};
const nombreOcasion = (id: string) => occasionLabel(id, 'es');
const listaY = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);
const listaO = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} o ${xs[xs.length - 1]}`);
/** «5 regalos gratis», «1 lista gratis para Navidad o Reyes»: las ocasiones van con la última parte. */
const creditosEs = (da: CouponCredits): string[] => {
  const partes: string[] = [];
  if (da.regalos !== null) partes.push(da.regalos === 1 ? '1 regalo gratis' : `${da.regalos} regalos gratis`);
  if (da.listas !== null) partes.push(da.listas === 1 ? '1 lista gratis' : `${da.listas} listas gratis`);
  if (da.ocasiones.length > 0 && partes.length > 0) partes[partes.length - 1] += ` para ${listaO(da.ocasiones.map(nombreOcasion))}`;
  return partes;
};
export const fechaCorta = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()}/${d.getMonth() + 1}${d.getFullYear() !== new Date().getFullYear() ? `/${String(d.getFullYear()).slice(2)}` : ''}`;
};
const isoDia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoy = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};
/** El último día cuenta entero: «hasta el 6/1» vence al empezar el 7/1. */
const finDelDia = (dia: string) => {
  const d = new Date(`${dia}T00:00:00`);
  d.setDate(d.getDate() + 1);
  return d;
};
/** «Hasta» se guarda exclusivo (el día siguiente a las 0): se muestra el día anterior. */
export const ultimoDia = (iso: string) => new Date(new Date(iso).getTime() - 1).toISOString();

export function estado(c: AdminCoupon): { clave: Clave; texto: string; activo?: true } {
  const now = Date.now();
  if (c.hasta !== null && new Date(c.hasta).getTime() <= now) return { clave: 'vencidos', texto: 'Vencido' };
  if (c.usados >= c.maxUsos) return { clave: 'agotados', texto: 'Agotado' };
  if (!c.activo) return { clave: 'pausados', texto: 'Pausado' };
  if (new Date(c.desde).getTime() > now) return { clave: 'vigentes', texto: `Empieza el ${fechaCorta(c.desde)}` };
  return { clave: 'vigentes', texto: 'Activo', activo: true };
}

interface Borrador {
  readonly descuento: number | null;
  readonly productos: readonly string[];
  readonly da: CouponCredits | null;
}

export function queDa(c: Borrador): string {
  const partes: string[] = [];
  if (c.descuento !== null) {
    const pl = c.productos.length > 0 ? listaY(c.productos.map(nombrePlan)) : 'todos los planes';
    partes.push(c.descuento === 100 ? `${pl} gratis` : `${c.descuento} % de descuento en ${pl}`);
  }
  if (c.da !== null) partes.push(...creditosEs(c.da));
  const t = listaY(partes);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Qué da el cupón, dicho para quien lo recibe: «un 21 % de descuento en los packs». */
function beneficio(c: Borrador): string {
  const partes: string[] = [];
  if (c.descuento !== null) {
    const packs = c.productos.length === 0 ? 'los packs' : c.productos.length === 1 ? `el pack ${nombrePlan(c.productos[0] as string)}` : `los packs ${listaY(c.productos.map(nombrePlan))}`;
    partes.push(c.descuento === 100 ? `gratis ${packs}` : `un ${c.descuento} % de descuento en ${packs}`);
  }
  if (c.da !== null) partes.push(...creditosEs(c.da));
  return listaY(partes);
}

const fechaLarga = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
};

/**
 * El texto para copiar o compartir (Claudia, 25/10): una línea y el link corto, que muestra el
 * cupón (con su imagen en la vista previa) y lo deja puesto para la compra. Con vos o con tú,
 * o en el idioma elegido arriba (con tú la marca lleva acento, como en el sitio; en inglés y en
 * portugués, la marca de ese idioma: marca.ts).
 */
const FRASES: Readonly<Record<IdiomaCupon, string>> = {
  'es-vos': 'Acá tenés un cupón para Regalale Bitcoin',
  'es-tu': 'Aquí tienes un cupón para Regálale Bitcoin',
  en: 'Here is a coupon for Gift’em Bitcoin',
  pt: 'Aqui está um cupom para o Gift em Bitcoin',
  it: 'Ecco un coupon per Regalale Bitcoin',
};

export function textoCupon(c: AdminCoupon, idioma: IdiomaCupon): { plano: string; html: string } {
  const frase = FRASES[idioma];
  const link = linkCorto(c.corto, idioma);
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return { plano: `${frase}: ${link}`, html: `<p>${esc(frase)}: <a href="${link}">${esc(link)}</a></p>` };
}

/**
 * Las imágenes subidas antes de esto tienen un diseño viejo (sin la caja del logotipo, 25/10): se
 * rehacen solas al abrir la página.
 */
const VISTA_DESDE = Date.parse('2026-10-25T16:00:00Z');
// En inglés y portugués cambió el logotipo de la imagen (Gift’em Bitcoin, 10/12/2026). Al publicar,
// poner acá el momento del deploy, para que también se rehagan las que se armen hasta entonces.
const VISTA_DESDE_GIFTEM = Date.parse('2026-12-14T19:00:00Z');
const vistaAlDia = (c: AdminCoupon, lang: UiLang = 'es') => {
  const creada = lang === 'es' ? (c.conVista ? c.vistaCreada : null) : c.vistas?.[lang];
  return creada != null && Date.parse(creada) >= (lang === 'en' || lang === 'pt' ? VISTA_DESDE_GIFTEM : VISTA_DESDE);
};

// Las fechas de un cupón son días de la Argentina: se dicen en esa hora (como en la página del cupón).
const fechaEn = (iso: string, lang: UiLang) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(iso));

/** Lo que dice la imagen del cupón en otro idioma: con los mismos textos que su página. */
function textosEn(c: AdminCoupon, lang: UiLang): { que: string; hasta: string | null; etiqueta: string } {
  const t = (k: Parameters<typeof translate>[1], v?: Record<string, string | number>) => translate(lang, k, v);
  const partes: string[] = [];
  if (c.descuento !== null) partes.push(c.descuento === 100 ? t('invitacion.gratis') : t('invitacion.descuento', { n: c.descuento }));
  if (c.da !== null) partes.push(...creditsParts(t, lang, c.da));
  const que = joinAnd(t, partes);
  const empieza = new Date(c.desde).getTime() > Date.now() ? fechaEn(c.desde, lang) : null;
  const hasta = c.hasta === null ? null : fechaEn(ultimoDia(c.hasta), lang);
  const fechas = empieza !== null ? (hasta === null ? t('cupon.desde', { fecha: empieza }) : t('cupon.del', { desde: empieza, hasta })) : hasta === null ? null : t('cupon.hasta', { fecha: hasta });
  return { que: que.charAt(0).toUpperCase() + que.slice(1), hasta: fechas, etiqueta: t('cupon.etiqueta').toLocaleUpperCase(lang) };
}

/**
 * Lo que dice la imagen del cupón (la vista previa del link). `logo`: el de quien lo promueve, si
 * cambió recién. `lang`: el idioma en que se comparte (de entrada, castellano).
 */
export function imagenCupon(c: AdminCoupon, logo?: string | null, lang: UiLang = 'es') {
  const logoUrl = logo !== undefined ? logo : c.conLogo ? `/api/c/${c.corto}/logo.png?v=${Date.now()}` : null;
  if (lang !== 'es') return { codigo: c.codigo, ...textosEn(c, lang), logo: logoUrl, lang };
  const que = beneficio(c).replace(/^un /, '');
  // Si todavía no empezó (el de un evento se comparte antes), las dos fechas.
  const empieza = new Date(c.desde).getTime() > Date.now() ? fechaLarga(c.desde) : null;
  const hasta = c.hasta === null ? null : fechaLarga(ultimoDia(c.hasta));
  const fechas = empieza !== null ? (hasta === null ? `Válido desde el ${empieza}` : `Válido del ${empieza} al ${hasta}`) : hasta === null ? null : `Válido hasta el ${hasta}`;
  return {
    codigo: c.codigo,
    que: que.charAt(0).toUpperCase() + que.slice(1),
    hasta: fechas,
    logo: logoUrl,
  };
}

/** Con descuento y créditos, combo; con regalos (solos o con listas), regalo; con solo listas, lista. */
const claseTipo = (c: Borrador) => (c.descuento !== null && c.da !== null ? 't-combo' : c.descuento !== null ? 't-plan' : c.da?.regalos != null ? 't-regalo' : 't-lista');

const errorTexto = (e: unknown): string => {
  if (!(e instanceof ApiFailure)) return 'No se pudo completar.';
  if (e.code === 'cupon_existente') return 'Ya existe un cupón con ese código. Elegí otro.';
  if (e.code === 'passkey_requerida') return 'Hace falta confirmar con tu passkey.';
  if (e.code === 'usos_menos_que_usados') return 'No puede ser menos que las personas que ya lo usaron.';
  if (e.code === 'cupon_de_un_uso') return 'Un cupón para un mail es de un solo uso.';
  if (e.code === 'pedido_invalido') return 'Revisá los datos del cupón.';
  if (e.code === 'lote_invalido') return 'Revisá el lote: nombre, prefijo (hasta 12 letras o números) y de 1 a 2000 cupones.';
  return 'No se pudo completar.';
};

/** Hace la acción; si el servidor pide passkey (sesión abierta por link), la pide y reintenta. */
async function conPasskey<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (!(e instanceof ApiFailure && e.code === 'passkey_requerida')) throw e;
    await signIn();
    return fn();
  }
}

export function CuponesPage() {
  const [cupones, setCupones] = useState<AdminCoupon[] | null>(null);
  const [lotes, setLotes] = useState<AdminCouponBatch[]>([]);
  const [acceso, setAcceso] = useState<'cargando' | 'afuera' | 'sinPermiso' | 'adentro'>('cargando');
  const [filtro, setFiltro] = useState<Filtro>('vigentes');
  const [vista, setVista] = useState<Vista>(() => {
    try {
      return localStorage.getItem(VISTA_KEY) === 'lista' ? 'lista' : 'cupones';
    } catch {
      return 'cupones';
    }
  });
  const [idioma, setIdioma] = useState<IdiomaCupon>(() => {
    const deEntrada: IdiomaCupon = browserTrato() === 'tu' ? 'es-tu' : 'es-vos';
    try {
      const i = localStorage.getItem(IDIOMA_KEY);
      return IDIOMAS.some((x) => x.id === i) ? (i as IdiomaCupon) : deEntrada;
    } catch {
      return deEntrada;
    }
  });
  const [conImagen] = useState(() => new Set<string>());
  const [hoja, setHoja] = useState(false);
  const [hojaMedio, setHojaMedio] = useState(false);
  const [logoDe, setLogoDe] = useState<AdminCoupon | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Cupones · Regalale Bitcoin';
  }, []);

  const cargar = async () => {
    try {
      const r = await api.adminCoupons();
      setCupones(r.cupones);
      setLotes(r.lotes);
      setAcceso('adentro');
    } catch (e) {
      setAcceso(e instanceof ApiFailure && e.status === 401 ? 'afuera' : e instanceof ApiFailure && e.status === 404 ? 'sinPermiso' : 'adentro');
      if (!(e instanceof ApiFailure && (e.status === 401 || e.status === 404))) setError('No se pudieron cargar los cupones.');
    }
  };
  useEffect(() => {
    void cargar();
  }, []);
  // Las imágenes que faltan se arman y se suben solas, de a una: así el link ya tiene la vista
  // previa del cupón la primera vez que se comparte (WhatsApp la guarda y no la vuelve a pedir).
  useEffect(() => {
    if (cupones === null) return;
    void (async () => {
      for (const c of cupones) if (estado(c).clave === 'vigentes') await subirImagen(c, 'es');
      // Y las del idioma elegido para compartir, así la vista previa ya sale en ese idioma.
      if (langDe(idioma) !== 'es') for (const c of cupones) if (estado(c).clave === 'vigentes') await subirImagen(c, langDe(idioma));
    })();
  }, [cupones, idioma]);

  const avisar = (m: string) => {
    setAviso(m);
    window.setTimeout(() => setAviso((a) => (a === m ? null : a)), 2200);
  };
  const copiar = (t: string, m: string) => navigator.clipboard.writeText(t).then(() => avisar(m), () => avisar('No se pudo copiar'));
  /**
   * Sube una vez por sesión la imagen del cupón para la vista previa del link. Va después de
   * copiar o compartir (el portapapeles pide que sea enseguida del toque) y, si falla, el link
   * muestra la imagen general del sitio.
   */
  const subirImagen = async (c: AdminCoupon, lang: UiLang = langDe(idioma)) => {
    const clave = `${c.codigo}:${lang}`;
    if (vistaAlDia(c, lang) || conImagen.has(clave)) return;
    conImagen.add(clave);
    try {
      const img = await couponImage(imagenCupon(c, undefined, lang));
      if (img !== null) await api.adminCouponPreview(c.codigo, img, lang);
    } catch {
      conImagen.delete(clave);
    }
  };
  /** Copia el mensaje del cupón: con el link como link donde se pueda, y si no, el texto plano. */
  const copiarCupon = async (c: AdminCoupon) => {
    const { plano, html } = textoCupon(c, idioma);
    try {
      if (typeof ClipboardItem === 'function' && typeof navigator.clipboard.write === 'function') {
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([plano], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]);
      } else {
        await navigator.clipboard.writeText(plano);
      }
      avisar('Cupón copiado');
    } catch {
      avisar('No se pudo copiar');
    }
    void subirImagen(c);
  };
  const compartir = (c: AdminCoupon) => {
    const text = textoCupon(c, idioma).plano;
    if (typeof navigator.share === 'function') navigator.share({ text }).catch(() => undefined);
    else void copiar(text, 'Texto copiado para compartir');
    void subirImagen(c);
  };
  const propuesta = (c: AdminCoupon) => void copiar(linkPropuesta(c.codigo, idioma), 'Link de la propuesta copiado');
  const cambiarIdioma = (i: IdiomaCupon) => {
    setIdioma(i);
    try {
      localStorage.setItem(IDIOMA_KEY, i);
    } catch {
      // Sin almacenamiento: vale para esta visita.
    }
  };
  /** Ampliar (o bajar) cuántas personas pueden usar el cupón. Pide passkey. */
  const cambiarUsos = async (c: AdminCoupon) => {
    const texto = window.prompt(`¿Hasta cuántas personas pueden usar ${c.codigo}? Ya lo usaron ${c.usados}.`, String(c.maxUsos));
    if (texto === null) return;
    const n = Number(texto.trim().replace(/\./g, ''));
    if (!Number.isInteger(n) || n < 1) {
      setError('Escribí un número entero, de 1 en adelante.');
      return;
    }
    try {
      await conPasskey(() => api.adminCouponUses(c.codigo, n));
      await cargar();
      avisar(`Ahora ${n === 1 ? 'lo puede usar 1 persona' : `lo pueden usar ${n} personas`}`);
    } catch (e) {
      setError(errorTexto(e));
    }
  };
  const pausar = async (c: AdminCoupon) => {
    try {
      await conPasskey(() => api.adminCouponActive(c.codigo, !c.activo));
      await cargar();
      avisar(c.activo ? 'Cupón pausado' : 'Cupón reactivado');
    } catch (e) {
      setError(errorTexto(e));
    }
  };
  const csvLote = async (l: AdminCouponBatch) => {
    try {
      bajarCsv(l.nombre, (await api.adminBatch(l.id)).cupones);
    } catch (e) {
      setError(errorTexto(e));
    }
  };
  const pausarLote = async (l: AdminCouponBatch) => {
    const pausar = l.activos > 0;
    try {
      await conPasskey(() => api.adminBatchActive(l.id, !pausar));
      await cargar();
      avisar(pausar ? 'Lote pausado' : 'Lote reactivado');
    } catch (e) {
      setError(errorTexto(e));
    }
  };
  const cambiarVista = (v: Vista) => {
    setVista(v);
    try {
      localStorage.setItem(VISTA_KEY, v);
    } catch {
      // Sin almacenamiento: la vista vale para esta visita.
    }
  };

  if (acceso === 'cargando') return <p class="cupones-vacio">…</p>;
  if (acceso === 'afuera' || acceso === 'sinPermiso') {
    return (
      <div class="cupones-app">
        <Cabecera />
        <main class="cupones-main">
          <p class="cupones-vacio">{acceso === 'afuera' ? 'Entrá con tu passkey para ver los cupones.' : 'Esta cuenta no es admin.'}</p>
          {acceso === 'afuera' && (
            <button
              type="button"
              class="cupones-principal"
              onClick={() => {
                signIn().then(() => cargar(), () => setError('No se pudo entrar.'));
              }}
            >
              Entrar con mi passkey
            </button>
          )}
          {error !== null && <p class="cupones-error">{error}</p>}
        </main>
      </div>
    );
  }

  // Por vencimiento (Claudia, 04/11/2026): los vencidos, del que venció último al más viejo; el
  // resto, del que vence antes al que vence después, y al final los que no vencen.
  const venceEn = (hasta: string | null) => (hasta === null ? Number.POSITIVE_INFINITY : Date.parse(hasta));
  // En «Todos», separados: primero los vigentes, después pausados, agotados y vencidos.
  const GRUPO: Readonly<Record<Clave, number>> = { vigentes: 0, pausados: 1, agotados: 2, vencidos: 3 };
  const orden = (ga: Clave, a: string | null, gb: Clave, b: string | null) =>
    GRUPO[ga] - GRUPO[gb] || (ga === 'vencidos' ? venceEn(b) - venceEn(a) : venceEn(a) - venceEn(b)) || 0;
  const esMedio = (c: AdminCoupon) => (c.socio ?? null) !== null;
  const visibles = (cupones ?? []).filter((c) => filtro === 'todos' || (filtro === 'medios' ? esMedio(c) : estado(c).clave === filtro)).sort((a, b) => orden(estado(a).clave, a.hasta, estado(b).clave, b.hasta));
  const lotesVisibles = lotes.filter((l) => filtro === 'todos' || (filtro !== 'medios' && estadoLote(l).clave === filtro)).sort((a, b) => orden(estadoLote(a).clave, a.hasta, estadoLote(b).clave, b.hasta));
  return (
    <div class="cupones-app">
      <Cabecera onNuevo={() => setHoja(true)} onMedio={() => setHojaMedio(true)} />
      <main class="cupones-main">
        {error !== null && <p class="cupones-error">{error}</p>}
        <div class="cupones-filtros" role="group" aria-label="Filtrar cupones">
          {(
            [
              ['vigentes', 'Vigentes'],
              ['pausados', 'Pausados'],
              ['vencidos', 'Vencidos'],
              ['agotados', 'Agotados'],
              ['medios', 'Medios'],
              ['todos', 'Todos'],
            ] as const
          ).map(([f, nombre]) => (
            <button key={f} type="button" class="cupones-filtro" aria-pressed={filtro === f} onClick={() => setFiltro(f)}>
              {nombre}
            </button>
          ))}
        </div>
        <div class="cupones-vista-barra">
          <span class="cupones-ayuda" aria-live="polite">
            {visibles.length === 1 ? '1 cupón' : `${visibles.length} cupones`}
            {lotesVisibles.length > 0 && (lotesVisibles.length === 1 ? ' · 1 lote' : ` · ${lotesVisibles.length} lotes`)}
          </span>
          <div class="cupones-vista" role="group" aria-label="Idioma al compartir">
            {IDIOMAS.map((i) => (
              <button key={i.id} type="button" aria-pressed={idioma === i.id} title={i.titulo} onClick={() => cambiarIdioma(i.id)}>
                {i.texto}
              </button>
            ))}
          </div>
          <div class="cupones-vista" role="group" aria-label="Ver como">
            <button type="button" aria-pressed={vista === 'cupones'} onClick={() => cambiarVista('cupones')}>
              Cupones
            </button>
            <button type="button" aria-pressed={vista === 'lista'} onClick={() => cambiarVista('lista')}>
              Lista
            </button>
          </div>
        </div>
        {visibles.length === 0 && lotesVisibles.length > 0 ? null : visibles.length === 0 ? (
          <p class="cupones-vacio">{filtro === 'vigentes' ? 'No hay cupones vigentes. Creá uno con «Nuevo cupón».' : filtro === 'medios' ? 'Todavía no hay cupones de medios. Creá uno con «Cupón para un medio».' : 'No hay cupones en esta lista.'}</p>
        ) : (
          <div class={`cupones-lista ${vista === 'lista' ? 'renglones' : 'grilla'}`}>
            {visibles.map((c) =>
              vista === 'lista' ? (
                <Renglon key={c.codigo} c={c} onCompartir={compartir} onCopiar={() => void copiarCupon(c)} onPausar={pausar} onLogo={setLogoDe} onUsos={cambiarUsos} onPropuesta={propuesta} />
              ) : (
                <Ticket key={c.codigo} c={c} onCompartir={compartir} onCopiar={() => void copiarCupon(c)} onPausar={pausar} onLogo={setLogoDe} onUsos={cambiarUsos} onPropuesta={propuesta} />
              ),
            )}
          </div>
        )}
        {lotesVisibles.length > 0 && (
          <>
            <h2 class="cupones-seccion">Lotes</h2>
            <div class="cupones-lista renglones">
              {lotesVisibles.map((l) => (
                <Lote key={l.id} l={l} onCsv={csvLote} onPausar={pausarLote} />
              ))}
            </div>
          </>
        )}
      </main>
      {logoDe !== null && (
        <EditarHoja
          c={logoDe}
          onCerrar={() => setLogoDe(null)}
          onListo={async (m) => {
            setLogoDe(null);
            await cargar();
            avisar(m);
          }}
        />
      )}
      {hoja && (
        <Hoja
          existentes={(cupones ?? []).map((c) => c.codigo)}
          onCerrar={() => setHoja(false)}
          onCreado={async (codigo) => {
            setHoja(false);
            await cargar();
            setFiltro('todos');
            avisar(`Cupón ${codigo} creado`);
          }}
          onLote={async (nombre, creados) => {
            setHoja(false);
            bajarCsv(nombre, creados);
            await cargar();
            setFiltro('todos');
            avisar(`Lote «${nombre}» creado: ${creados.length} cupones. Bajó el CSV con los links.`);
          }}
        />
      )}
      {hojaMedio && (
        <MedioHoja
          existentes={(cupones ?? []).map((c) => c.codigo)}
          idioma={idioma}
          onCerrar={() => setHojaMedio(false)}
          onCreado={async (codigo, i) => {
            // Las imágenes del link se suben solas al recargar, en castellano y en el idioma elegido.
            cambiarIdioma(i);
            await cargar();
            setFiltro('medios');
            avisar(`Cupón ${codigo} creado`);
          }}
        />
      )}
      {aviso !== null && (
        <div class="cupones-toast" role="status">
          {aviso}
        </div>
      )}
    </div>
  );
}

function Cabecera({ onNuevo, onMedio }: { onNuevo?: () => void; onMedio?: () => void }) {
  return (
    <header class="cupones-cabecera">
      <h1>
        Cupones<small>Regalale Bitcoin</small>
      </h1>
      {onNuevo !== undefined && (
        <div class="cupones-cabecera-botones">
          {onMedio !== undefined && (
            <button type="button" class="cupones-nuevo cupones-nuevo-medio" onClick={onMedio}>
              Cupón para un medio
            </button>
          )}
          <button type="button" class="cupones-nuevo" onClick={onNuevo}>
            Nuevo cupón
          </button>
        </div>
      )}
    </header>
  );
}

interface Acciones {
  readonly c: AdminCoupon;
  readonly onCompartir: (c: AdminCoupon) => void;
  readonly onCopiar: (codigo: string) => void;
  readonly onPausar: (c: AdminCoupon) => void;
  readonly onLogo: (c: AdminCoupon) => void;
  readonly onUsos: (c: AdminCoupon) => void;
  readonly onPropuesta: (c: AdminCoupon) => void;
}

function BotonesAcciones({ c, onCompartir, onCopiar, onPausar, onLogo, onUsos, onPropuesta, corto }: Acciones & { corto: boolean }) {
  const e = estado(c);
  return (
    <div class="cupones-acciones">
      <button type="button" class="cupones-accion" onClick={() => onCompartir(c)}>
        Compartir
      </button>
      <button type="button" class="cupones-accion" onClick={() => onCopiar(c.codigo)}>
        {corto ? 'Copiar' : 'Copiar mensaje'}
      </button>
      {c.email === null && (
        <button type="button" class="cupones-accion" onClick={() => onUsos(c)}>
          Usos
        </button>
      )}
      <button type="button" class="cupones-accion" onClick={() => onLogo(c)}>
        Editar
      </button>
      {(c.socio ?? null) !== null && (
        <button type="button" class="cupones-accion" title="Copia el link de la propuesta para el medio" onClick={() => onPropuesta(c)}>
          Propuesta
        </button>
      )}
      {e.clave !== 'vencidos' && e.clave !== 'agotados' && (
        <button type="button" class="cupones-accion" onClick={() => onPausar(c)}>
          {c.activo ? 'Pausar' : 'Reactivar'}
        </button>
      )}
    </div>
  );
}

/** Cuántos lo usaron, en qué planes y cuántos sats se dejaron de cobrar. */
function Usos({ c }: { c: AdminCoupon }) {
  const planes = Object.entries(c.porProducto).map(([p, n]) => `${nombrePlan(p)} ${n}`);
  return (
    <>
      <span>
        {c.usados} de {c.maxUsos} {c.maxUsos === 1 ? 'persona lo usó' : 'personas lo usaron'}
        {c.reservados > 0 && ` · ${c.reservados} en pago`}
      </span>
      {(planes.length > 0 || c.satsResignados !== '0') && (
        <span>
          {planes.length > 0 && `${planes.join(', ')} · `}
          {formatSats(BigInt(c.satsResignados), 'es')} resignados
        </span>
      )}
    </>
  );
}

/** La imagen del cupón, armada acá mismo (igual a la que se sube para la vista previa del link). */
function DisenoCupon({ c }: { c: AdminCoupon }) {
  const [src, setSrc] = useState<string | null>(null);
  const clave = JSON.stringify([c.codigo, c.descuento, c.productos, c.da, c.desde, c.hasta, c.conLogo]);
  useEffect(() => {
    let vale = true;
    // Si el logo no se pudo bajar, el cupón igual, sin él.
    void (async () => {
      const img = (await couponImage(imagenCupon(c))) ?? (c.conLogo ? await couponImage(imagenCupon(c, null)) : null);
      if (vale && img !== null) setSrc(`data:image/jpeg;base64,${img}`);
    })();
    return () => {
      vale = false;
    };
  }, [clave]);
  return src === null ? <div class="ticket-diseno ticket-diseno-cargando" aria-hidden="true" /> : <img class="ticket-diseno" src={src} alt={`Cupón ${c.codigo}`} />;
}

function Ticket(props: Acciones) {
  const { c } = props;
  const e = estado(c);
  const pct = Math.min(100, Math.round((c.usados / c.maxUsos) * 100));
  const reg = c.da?.regalos ?? null;
  const lis = c.da?.listas ?? null;
  const nReg = (n: number) => `+${n} ${n === 1 ? 'regalo' : 'regalos'}`;
  const nLis = (n: number) => `+${n} ${n === 1 ? 'lista' : 'listas'}`;
  // El valor grande: el descuento o, sin descuento, los regalos (o las listas); lo demás va como extra.
  const valor = c.descuento !== null ? (c.descuento === 100 ? 'Gratis' : `${c.descuento}%`) : `+${reg ?? lis ?? 0}`;
  const sub = c.descuento !== null ? (c.descuento === 100 ? 'plan' : 'off') : reg !== null ? (reg === 1 ? 'regalo' : 'regalos') : lis === 1 ? 'lista' : 'listas';
  const extras = [c.descuento !== null && reg !== null ? nReg(reg) : null, lis !== null && (c.descuento !== null || reg !== null) ? nLis(lis) : null].filter((x) => x !== null);
  return (
    <article class={`cupones-ticket ${claseTipo(c)}${e.activo ? '' : ' apagado'}`}>
      {/* El diseño del cupón, como se ve al compartirlo (Claudia, 25/10); en la lista no va. */}
      <DisenoCupon c={c} />
      <div class="ticket-talon">
        <div class="ticket-valor">
          <span>{valor}</span>
          <small>{sub}</small>
        </div>
        {extras.length > 0 && <span class="ticket-extra">{extras.join(' · ')}</span>}
      </div>
      {/* Lo que ya dice el diseño no se repite: quedan el estado, para quién y cuántos lo usaron (Claudia, 25/10). */}
      <div class="ticket-cuerpo">
        <div class="ticket-codigo ticket-codigo-solo-estado">
          <span class={`cupones-estado${e.activo ? ' activo' : ''}`}>{e.texto}</span>
        </div>
        <div class="ticket-meta">
          {c.email !== null && <span class="ticket-mail">Para {c.email}</span>}
          <Usos c={c} />
        </div>
        <div class="cupones-barra" aria-hidden="true">
          <i style={{ width: `${pct}%` }} />
        </div>
      </div>
      <BotonesAcciones {...props} corto />
    </article>
  );
}

function Renglon(props: Acciones) {
  const { c } = props;
  const e = estado(c);
  const [abierto, setAbierto] = useState(false);
  return (
    <article class={`cupones-renglon ${claseTipo(c)}${e.activo ? '' : ' apagado'}`}>
      <button type="button" class="renglon-cab" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        <span class="r-marca" aria-hidden="true" />
        <span class="r-cuerpo">
          <span>
            <b>{c.codigo}</b>
            <span class={`cupones-estado${e.activo ? ' activo' : ''}`}>{e.texto}</span>
          </span>
          <small>
            {queDa(c)}
            {c.hasta !== null && `, hasta el ${fechaCorta(ultimoDia(c.hasta))}`}
          </small>
        </span>
        <span class="r-usos" aria-label={`${c.usados} de ${c.maxUsos} personas`}>
          {c.usados}/{c.maxUsos}
        </span>
      </button>
      {abierto && (
        <>
          <div class="ticket-meta renglon-meta">
            {c.email !== null && <span class="ticket-mail">Para {c.email}</span>}
            <Usos c={c} />
            {c.nota !== '' && <span class="ticket-nota">{c.nota}</span>}
          </div>
          <BotonesAcciones {...props} corto={false} />
        </>
      )}
    </article>
  );
}

function Lote({ l, onCsv, onPausar }: { l: AdminCouponBatch; onCsv: (l: AdminCouponBatch) => void; onPausar: (l: AdminCouponBatch) => void }) {
  const e = estadoLote(l);
  const [abierto, setAbierto] = useState(false);
  const tipo = claseTipo(l);
  return (
    <article class={`cupones-renglon ${tipo}${e.activo ? '' : ' apagado'}`}>
      <button type="button" class="renglon-cab" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        <span class="r-marca" aria-hidden="true" />
        <span class="r-cuerpo">
          <span>
            <b>{l.nombre}</b>
            <span class={`cupones-estado${e.activo ? ' activo' : ''}`}>{e.texto}</span>
          </span>
          <small>
            {queDa(l)}
            {l.hasta !== null && `, hasta el ${fechaCorta(ultimoDia(l.hasta))}`}
          </small>
        </span>
        <span class="r-usos" aria-label={`${l.usados} de ${l.total} cupones usados`}>
          {l.usados}/{l.total}
        </span>
      </button>
      {abierto && (
        <>
          <div class="ticket-meta renglon-meta">
            <span>
              {l.total} {l.total === 1 ? 'cupón' : 'cupones'} de un solo uso
              {l.conMail > 0 ? `, ${l.conMail === l.total ? 'cada uno para un mail' : `${l.conMail} con mail`}` : ', sueltos'}
            </span>
            <span>
              Creado el {fechaCorta(l.creado)} por {l.creadoPor}
            </span>
            {l.nota !== '' && <span class="ticket-nota">{l.nota}</span>}
          </div>
          <div class="cupones-acciones">
            <button type="button" class="cupones-accion" onClick={() => onCsv(l)}>
              Bajar CSV con links
            </button>
            {e.clave !== 'vencidos' && e.clave !== 'agotados' && (
              <button type="button" class="cupones-accion" onClick={() => onPausar(l)}>
                {l.activos > 0 ? 'Pausar el lote' : 'Reactivar el lote'}
              </button>
            )}
          </div>
        </>
      )}
    </article>
  );
}

type Para = 'todos' | 'mail' | 'lote';

/**
 * Editar un cupón y sus datos (Rodolfo, 14/12/2026): qué da, vigencia, usos, nota, y el nombre,
 * el link y el logo de quien lo promueve, con una sola passkey. El logo se sube como venga, se le
 * saca el fondo y se recorta (Claudia, 25/10), y se ve cómo queda en la imagen del link antes de
 * guardar. El código y el link corto no cambian.
 */
function EditarHoja({ c, onCerrar, onListo }: { c: AdminCoupon; onCerrar: () => void; onListo: (aviso: string) => Promise<void> }) {
  const [k, setK] = useState<Condiciones>(() => condicionesDe(c));
  const [desde, setDesde] = useState(isoDia(new Date(c.desde)));
  const [hasta, setHasta] = useState(c.hasta === null ? '' : isoDia(new Date(ultimoDia(c.hasta))));
  const [usos, setUsos] = useState(c.maxUsos);
  const [nota, setNota] = useState(c.nota);
  const [socio, setSocio] = useState(c.socio ?? '');
  const [socioLink, setSocioLink] = useState(c.socioLink ?? '');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [quitarFondo, setQuitarFondo] = useState(true);
  const [sacarLogo, setSacarLogo] = useState(false);
  const [logo, setLogo] = useState<PreparedLogo | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const borrador = borradorDe(k);

  // La imagen del link con lo que está cargado: condiciones nuevas y el logo nuevo, el de antes o ninguno.
  const clave = JSON.stringify([borrador, desde, hasta]);
  useEffect(() => {
    let vale = true;
    setError(null);
    void (async () => {
      const listo = archivo === null ? null : await prepareLogo(archivo, quitarFondo);
      if (!vale) return;
      if (archivo !== null && listo === null) setError('No se pudo leer esa imagen. Probá con un PNG, JPG, WebP o SVG.');
      setLogo(listo);
      const borr = { ...c, ...borrador, desde: new Date(`${desde}T00:00:00`).toISOString(), hasta: hasta === '' ? null : finDelDia(hasta).toISOString() };
      // Si el logo de antes no se pudo bajar, la imagen igual, sin él.
      const img = (await couponImage(imagenCupon(borr, listo?.url ?? (sacarLogo ? null : undefined)))) ?? (await couponImage(imagenCupon(borr, listo?.url ?? null)));
      if (vale) setVista(img === null ? null : `data:image/jpeg;base64,${img}`);
    })();
    return () => {
      vale = false;
    };
  }, [archivo, quitarFondo, sacarLogo, clave]);

  const guardar = async () => {
    const err = errorCondiciones(k) || (hasta === '' ? (desde === '' ? 'Completá desde.' : '') : errorVigencia(desde, hasta));
    if (err !== '') return setError(err);
    if (!(usos >= 1)) return setError('Poné al menos 1 persona.');
    if (usos < c.usados + c.reservados) return setError(errorTexto(new ApiFailure(409, 'usos_menos_que_usados')));
    if (socio.trim() === '' && socioLink.trim() !== '') return setError('El link va con el nombre de quien lo promueve.');
    if (socioLink.trim() !== '' && !/^https:\/\/[^\s/]+\.[^\s]+$/i.test(socioLink.trim())) return setError('El link a su sitio tiene que empezar con https://');
    setBusy(true);
    setError(null);
    try {
      await conPasskey(() =>
        api.adminEditCoupon(c.codigo, {
          descuento: borrador.descuento,
          productos: [...borrador.productos],
          da: borrador.da,
          desde: new Date(`${desde}T00:00:00`).toISOString(),
          hasta: hasta === '' ? null : finDelDia(hasta).toISOString(),
          maxUsos: c.email !== null ? 1 : usos,
          nota,
          socio: socio.trim() === '' ? null : socio.trim(),
          link: socioLink.trim() === '' ? null : socioLink.trim(),
          ...(logo !== null ? { logo: logo.png } : sacarLogo ? { logo: null } : {}),
        }),
      );
      await onListo(`Cupón ${c.codigo} guardado`);
    } catch (e) {
      setError(errorTexto(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div class="cupones-velo" onClick={onCerrar} />
      <section class="cupones-hoja" role="dialog" aria-modal="true" aria-labelledby="editar-titulo">
        <h2 id="editar-titulo">Editar {c.codigo}</h2>
        <p class="cupones-ayuda">El código y el link corto no cambian. Los cambios valen desde ya, también para quien ya tiene el link.</p>
        <div class="cupones-grupo">
          <label for="editar-socio">Nombre de quien lo promueve</label>
          <input id="editar-socio" type="text" maxLength={60} value={socio} placeholder="Ej.: Bitcoin Podcast" onInput={(e) => setSocio((e.currentTarget as HTMLInputElement).value)} />
          <span class="cupones-ayuda">Con el nombre, quien entra por el link del cupón ve arriba de la web «Te invita {socio.trim() || 'Bitcoin Podcast'}…». Vacío, no es de un medio.</span>
          <label for="editar-link">Link a su sitio (opcional)</label>
          <input id="editar-link" type="url" maxLength={300} value={socioLink} placeholder="https://…" onInput={(e) => setSocioLink((e.currentTarget as HTMLInputElement).value)} />
        </div>
        <div class="cupones-grupo">
          <label for="editar-logo">{c.conLogo ? 'Cambiar el logo' : 'Logo (opcional)'}</label>
          <input id="editar-logo" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(e) => setArchivo((e.currentTarget as HTMLInputElement).files?.[0] ?? null)} />
          <label class="cupones-check">
            <input type="checkbox" checked={quitarFondo} onChange={(e) => setQuitarFondo((e.currentTarget as HTMLInputElement).checked)} />
            Quitar el fondo
          </label>
          {c.conLogo && archivo === null && (
            <label class="cupones-check">
              <input type="checkbox" checked={sacarLogo} onChange={(e) => setSacarLogo((e.currentTarget as HTMLInputElement).checked)} />
              Sacar el logo
            </label>
          )}
          {logo !== null && (
            <span class="cupones-ayuda">
              {logo.sinFondo ? 'Le saqué el fondo y lo recorté.' : quitarFondo ? 'No tenía un fondo liso: lo recorté.' : 'Lo recorté.'}
              {logo.placa && ' Es claro: va sobre una plaquita oscura para que se vea.'}
            </span>
          )}
        </div>
        {vista !== null && <img class="cupones-logo-vista" src={vista} alt="Cómo se ve el cupón al compartirlo" />}
        <CamposCondiciones k={k} set={setK} />
        <CamposVigencia desde={desde} hasta={hasta} setDesde={setDesde} setHasta={setHasta} />
        {c.email === null && (
          <div class="cupones-grupo">
            <label for="editar-usos">Cuántas personas pueden usarlo</label>
            <input id="editar-usos" type="number" min={1} max={1000000} inputMode="numeric" value={usos} onInput={(e) => setUsos(Math.floor(Number((e.currentTarget as HTMLInputElement).value)))} />
            <span class="cupones-ayuda">
              Ya lo {c.usados === 1 ? 'usó 1 persona' : `usaron ${c.usados} personas`}
              {c.reservados > 0 && ` y ${c.reservados} están pagando`}: no puede ser menos.
            </span>
          </div>
        )}
        <div class="cupones-grupo">
          <label for="editar-nota">Nota interna</label>
          <textarea id="editar-nota" maxLength={300} value={nota} onInput={(e) => setNota((e.currentTarget as HTMLTextAreaElement).value)} />
        </div>
        <div class="cupones-error" role="alert">
          {error}
        </div>
        <button type="button" class="cupones-principal" disabled={busy} onClick={() => void guardar()}>
          {busy ? 'Confirmá con tu passkey…' : 'Guardar cambios'}
        </button>
      </section>
    </>
  );
}

/** Qué da un cupón: los controles de «Nuevo cupón», también en «Cupón para un medio». */
interface Condiciones {
  readonly conDescuento: boolean;
  readonly conCreditos: boolean;
  readonly planes: readonly string[];
  readonly pct: number;
  readonly regalos: number;
  readonly listas: number;
  readonly ocasiones: readonly string[];
}
const borradorDe = (k: Condiciones): Borrador => ({
  descuento: k.conDescuento ? k.pct : null,
  productos: PLANES.filter((p) => k.planes.includes(p)),
  da:
    k.conCreditos && (k.regalos > 0 || k.listas > 0)
      ? { regalos: k.regalos > 0 ? k.regalos : null, listas: k.listas > 0 ? k.listas : null, ocasiones: OCASIONES.filter((o) => k.ocasiones.includes(o)) as string[] }
      : null,
});
/** Las condiciones de un borrador (o de la oferta estándar), para cargarlas en los controles. */
const condicionesDe = (o: { descuento: number | null; productos: readonly string[]; da: CouponCredits | null }): Condiciones => ({
  conDescuento: o.descuento !== null,
  conCreditos: o.da !== null,
  planes: [...o.productos],
  pct: o.descuento ?? 21,
  regalos: o.da?.regalos ?? 0,
  listas: o.da?.listas ?? 0,
  ocasiones: [...(o.da?.ocasiones ?? [])],
});
const errorCondiciones = ({ conDescuento, conCreditos, pct, regalos, listas }: Condiciones): string => {
  if (!conDescuento && !conCreditos) return 'Marcá qué da el cupón: descuento, regalos o listas, o las dos cosas.';
  if (conDescuento && !(pct >= 1 && pct <= 100)) return 'El descuento va de 1 % a 100 %.';
  if (conCreditos && !(regalos >= 0 && regalos <= 100 && listas >= 0 && listas <= 100)) return 'Regalos y listas van de 0 a 100.';
  if (conCreditos && regalos === 0 && listas === 0) return 'Poné al menos 1 regalo o 1 lista, o sacá «Regalos o listas gratis».';
  return '';
};
const errorVigencia = (desde: string, hasta: string): string => {
  if (desde === '' || hasta === '') return 'Completá desde y hasta.';
  if (hasta < desde) return 'La fecha de fin es anterior a la de inicio.';
  if (finDelDia(hasta) <= new Date()) return 'La fecha de fin ya pasó.';
  return '';
};

function CamposCondiciones({ k, set }: { k: Condiciones; set: (k: Condiciones) => void }) {
  const { conDescuento, conCreditos, planes, pct, regalos, listas, ocasiones } = k;
  const setConDescuento = (conDescuento: boolean) => set({ ...k, conDescuento });
  const setConCreditos = (conCreditos: boolean) => set({ ...k, conCreditos });
  const setPlanes = (planes: readonly string[]) => set({ ...k, planes });
  const setPct = (pct: number) => set({ ...k, pct });
  const setRegalos = (regalos: number) => set({ ...k, regalos });
  const setListas = (listas: number) => set({ ...k, listas });
  const setOcasiones = (ocasiones: readonly string[]) => set({ ...k, ocasiones });
  return (
    <>
        <div class="cupones-grupo">
          <span class="cupones-titulo">¿Qué da?</span>
          <div class="cupones-segmento" role="group" aria-label="¿Qué da?">
            <button type="button" aria-pressed={conDescuento} onClick={() => setConDescuento(!conDescuento)}>
              Descuento en planes
            </button>
            <button type="button" aria-pressed={conCreditos} onClick={() => setConCreditos(!conCreditos)}>
              Regalos o listas gratis
            </button>
          </div>
          <span class="cupones-ayuda">Podés marcar uno o los dos.</span>
        </div>
        {conDescuento && (
          <>
            <div class="cupones-grupo">
              <span class="cupones-titulo">Planes</span>
              <div class="cupones-chips" role="group" aria-label="Planes">
                {PLANES.map((p) => (
                  <button key={p} type="button" class="cupones-chip" aria-pressed={planes.includes(p)} onClick={() => setPlanes(planes.includes(p) ? planes.filter((x) => x !== p) : [...planes, p])}>
                    {nombrePlan(p)}
                  </button>
                ))}
              </div>
              <span class="cupones-ayuda">Si no marcás ninguno, vale para todos.</span>
            </div>
            <div class="cupones-grupo">
              <label for="cupon-pct">Descuento</label>
              <div class="cupones-porcentaje">
                <input id="cupon-pct" type="range" min={1} max={100} value={pct} onInput={(e) => setPct(Number((e.currentTarget as HTMLInputElement).value))} />
                <output for="cupon-pct">{pct}%</output>
              </div>
              <div class="cupones-chips">
                {[10, 21, 50, 100].map((n) => (
                  <button key={n} type="button" class="cupones-chip" aria-pressed={pct === n} onClick={() => setPct(n)}>
                    {n}%
                  </button>
                ))}
              </div>
              <span class="cupones-ayuda">Con 100 % el plan sale gratis y se acredita sin pago.</span>
            </div>
          </>
        )}
        {conCreditos && (
          <>
            <div class="cupones-grupo">
              <span class="cupones-titulo">Regalos</span>
              <div class="cupones-contador" role="group" aria-label="Regalos por persona">
                <button type="button" aria-label="Uno menos" onClick={() => setRegalos(Math.max(0, regalos - 1))}>
                  −
                </button>
                <input type="number" min={0} max={100} value={regalos} aria-label="Regalos" onInput={(e) => setRegalos(Math.max(0, Math.floor(Number((e.currentTarget as HTMLInputElement).value))))} />
                <button type="button" aria-label="Uno más" onClick={() => setRegalos(Math.min(100, regalos + 1))}>
                  +
                </button>
              </div>
            </div>
            <div class="cupones-grupo">
              <span class="cupones-titulo">Listas</span>
              <div class="cupones-contador" role="group" aria-label="Listas por persona">
                <button type="button" aria-label="Uno menos" onClick={() => setListas(Math.max(0, listas - 1))}>
                  −
                </button>
                <input type="number" min={0} max={100} value={listas} aria-label="Listas" onInput={(e) => setListas(Math.max(0, Math.floor(Number((e.currentTarget as HTMLInputElement).value))))} />
                <button type="button" aria-label="Uno más" onClick={() => setListas(Math.min(100, listas + 1))}>
                  +
                </button>
              </div>
            </div>
            <span class="cupones-ayuda">Cada persona recibe esa cantidad. Se suman como créditos al canjear el cupón y no vencen. El descuento se usa aparte, una vez, al comprar.</span>
            <div class="cupones-grupo">
              <span class="cupones-titulo">Para qué ocasión</span>
              <div class="cupones-chips" role="group" aria-label="Para qué ocasión">
                {OCASIONES_Y_CUALQUIERA.map((o) => (
                  <button
                    key={o}
                    type="button"
                    class="cupones-chip"
                    aria-pressed={o === '' ? ocasiones.length === 0 : ocasiones.includes(o)}
                    onClick={() => setOcasiones(o === '' ? [] : ocasiones.includes(o) ? ocasiones.filter((x) => x !== o) : [...ocasiones, o])}
                  >
                    {o === '' ? 'Cualquiera' : nombreOcasion(o)}
                  </button>
                ))}
              </div>
              <span class="cupones-ayuda">Podés tildar varias. Con ocasiones tildadas, esos créditos solo sirven para regalos o listas de alguna de ellas.</span>
            </div>
          </>
        )}
    </>
  );
}

function CamposVigencia({ desde, hasta, setDesde, setHasta }: { desde: string; hasta: string; setDesde: (d: string) => void; setHasta: (d: string) => void }) {
  const rapida = (fn: () => [Date, Date]) => {
    const [a, b] = fn();
    setDesde(isoDia(a));
    setHasta(isoDia(b));
  };
  return (
        <div class="cupones-grupo">
          <span class="cupones-titulo">Vigencia</span>
          <div class="cupones-fila">
            <label class="cupones-ayuda">
              Desde
              <input type="date" value={desde} onInput={(e) => setDesde((e.currentTarget as HTMLInputElement).value)} />
            </label>
            <label class="cupones-ayuda">
              Hasta
              <input type="date" value={hasta} onInput={(e) => setHasta((e.currentTarget as HTMLInputElement).value)} />
            </label>
          </div>
          <div class="cupones-chips">
            <button
              type="button"
              class="cupones-chip"
              onClick={() =>
                rapida(() => {
                  const b = hoy();
                  b.setMonth(b.getMonth() + 1);
                  return [hoy(), b];
                })
              }
            >
              Un mes
            </button>
            <button
              type="button"
              class="cupones-chip"
              onClick={() =>
                rapida(() => {
                  const h = hoy();
                  const y = h.getMonth() === 0 && h.getDate() <= 6 ? h.getFullYear() - 1 : h.getFullYear();
                  const a = new Date(y, 11, 1);
                  return [a < h ? h : a, new Date(y + 1, 0, 6)];
                })
              }
            >
              Navidad y Reyes
            </button>
            <button type="button" class="cupones-chip" onClick={() => rapida(() => [hoy(), new Date(hoy().getFullYear(), 11, 31)])}>
              Hasta fin de año
            </button>
          </div>
        </div>
  );
}

const DIA_MS = 86_400_000;
/** La oferta estándar de entrada, hasta que llega la del servidor (Rodolfo, 14/12/2026). */
const OFERTA_DE_ENTRADA: MediaOffer = { descuento: null, productos: [], da: { regalos: null, listas: 1, ocasiones: [] }, maxUsos: 50, dias: 30 };
const hastaEnDias = (dias: number) => {
  const d = hoy();
  d.setDate(d.getDate() + dias);
  return isoDia(d);
};

/**
 * «Cupón para un medio» (handoff 14/12/2026): una sola hoja y una sola passkey para el cupón de un
 * podcast, canal o medio, con su nombre, su logo y el link a su sitio. Viene cargada con la oferta
 * estándar (que se puede cambiar para este caso o guardar como nueva estándar). Al terminar, los
 * dos links: la propuesta para mandarle al medio y el link corto para su audiencia.
 */
function MedioHoja({
  existentes,
  idioma: idiomaInicial,
  onCerrar,
  onCreado,
}: {
  existentes: string[];
  idioma: IdiomaCupon;
  onCerrar: () => void;
  onCreado: (codigo: string, idioma: IdiomaCupon) => Promise<void>;
}) {
  const [socio, setSocio] = useState('');
  const [codigo, setCodigo] = useState('');
  const [codigoTocado, setCodigoTocado] = useState(false);
  const [link, setLink] = useState('');
  const [idioma, setIdioma] = useState<IdiomaCupon>(idiomaInicial);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [quitarFondo, setQuitarFondo] = useState(true);
  const [logo, setLogo] = useState<PreparedLogo | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [k, setK] = useState<Condiciones>(() => condicionesDe(OFERTA_DE_ENTRADA));
  const [desde, setDesde] = useState(isoDia(hoy()));
  const [hasta, setHasta] = useState(hastaEnDias(OFERTA_DE_ENTRADA.dias));
  const [usos, setUsos] = useState(OFERTA_DE_ENTRADA.maxUsos);
  const [oferta, setOferta] = useState<MediaOffer>(OFERTA_DE_ENTRADA);
  const [conConductor, setConConductor] = useState(false);
  const [codigoConductor, setCodigoConductor] = useState('');
  const [usosConductor, setUsosConductor] = useState(1);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [busy, setBusy] = useState(false);
  const [hecho, setHecho] = useState<{ codigo: string; corto: string; conductor: { codigo: string; corto: string } | null } | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);

  const cargarOferta = (o: MediaOffer) => {
    setOferta(o);
    setK(condicionesDe(o));
    setDesde(isoDia(hoy()));
    setHasta(hastaEnDias(o.dias));
    setUsos(o.maxUsos);
  };
  useEffect(() => {
    api.mediaOffer().then(cargarOferta, () => undefined);
  }, []);

  const c = (codigoTocado ? codigo : codigoDeNombre(socio)).trim().toUpperCase();
  const cc = (codigoConductor.trim() === '' ? `${c.slice(0, 17)}VIP` : codigoConductor).trim().toUpperCase();
  const borrador = borradorDe(k);
  const repetido = c.length >= 4 && existentes.includes(c);

  // El logo listo y la imagen del link con él, cada vez que cambia el archivo, el fondo o qué da.
  const clave = JSON.stringify([c, borrador, desde, hasta, idioma]);
  useEffect(() => {
    let vale = true;
    void (async () => {
      const listo = archivo === null ? null : await prepareLogo(archivo, quitarFondo);
      if (!vale) return;
      if (archivo !== null && listo === null) setError('No se pudo leer esa imagen. Probá con un PNG, JPG, WebP o SVG.');
      setLogo(listo);
      const borr = { ...borrador, codigo: c || 'CODIGO', desde: new Date(`${desde}T00:00:00`).toISOString(), hasta: hasta === '' ? null : finDelDia(hasta).toISOString(), conLogo: false, corto: '' } as unknown as AdminCoupon;
      const img = await couponImage(imagenCupon(borr, listo?.url ?? null, langDe(idioma)));
      if (vale) setVista(img === null ? null : `data:image/jpeg;base64,${img}`);
    })();
    return () => {
      vale = false;
    };
  }, [archivo, quitarFondo, clave]);

  const validar = (): string => {
    if (socio.trim() === '') return 'Escribí el nombre del medio.';
    if (!/^[A-Z0-9]{4,20}$/.test(c)) return 'El código tiene que tener de 4 a 20 letras o números, sin espacios ni acentos.';
    if (repetido) return `Ya existe un cupón ${c}. Elegí otro código.`;
    if (link.trim() !== '' && !/^https:\/\/[^\s/]+\.[^\s]+$/i.test(link.trim())) return 'El link a su sitio tiene que empezar con https://';
    const errK = errorCondiciones(k) || errorVigencia(desde, hasta);
    if (errK !== '') return errK;
    if (!(usos >= 1)) return 'Poné al menos 1 persona.';
    if (conConductor) {
      if (!/^[A-Z0-9]{4,20}$/.test(cc)) return 'El código del influencer tiene que tener de 4 a 20 letras o números.';
      if (cc === c || existentes.includes(cc)) return `Ya existe un cupón ${cc}. Elegí otro código para el influencer.`;
      if (!(usosConductor >= 1 && usosConductor <= 1000)) return 'El cupón del influencer va de 1 a 1000 usos.';
    }
    return '';
  };

  const crear = async () => {
    const err = validar();
    if (err !== '') return setError(err);
    setBusy(true);
    setError('');
    try {
      const r = await conPasskey(() =>
        api.adminCreateMediaCoupon({
          codigo: c,
          socio: socio.trim(),
          link: link.trim() === '' ? null : link.trim(),
          logo: logo?.png ?? null,
          descuento: borrador.descuento,
          productos: [...borrador.productos],
          da: borrador.da,
          desde: new Date(`${desde}T00:00:00`).toISOString(),
          hasta: finDelDia(hasta).toISOString(),
          maxUsos: usos,
          conductor: conConductor ? { codigo: cc, maxUsos: usosConductor } : null,
        }),
      );
      setHecho(r);
      await onCreado(r.codigo, idioma);
    } catch (e) {
      setError(errorTexto(e));
    } finally {
      setBusy(false);
    }
  };

  /** Guardar lo que está cargado como la oferta estándar (la que ve la propuesta de un medio sin cupón). */
  const guardarEstandar = async () => {
    const err = errorCondiciones(k) || errorVigencia(desde, hasta);
    if (err !== '') return setError(err);
    const dias = Math.round((finDelDia(hasta).getTime() - new Date(`${desde}T00:00:00`).getTime()) / DIA_MS);
    setBusy(true);
    setError('');
    try {
      const o = await conPasskey(() => api.adminMediaOffer({ descuento: borrador.descuento, productos: [...borrador.productos], da: borrador.da, maxUsos: usos, dias }));
      setOferta(o);
      setAviso('Oferta estándar guardada.');
    } catch (e) {
      setError(errorTexto(e));
    } finally {
      setBusy(false);
    }
  };

  const copiarLink = (texto: string) =>
    navigator.clipboard.writeText(texto).then(
      () => {
        setCopiado(texto);
        window.setTimeout(() => setCopiado((x) => (x === texto ? null : x)), 1800);
      },
      () => setError('No se pudo copiar: seleccioná el link a mano.'),
    );

  const queEstandar = queDa({ descuento: oferta.descuento, productos: oferta.productos, da: oferta.da });
  const estandarTexto = `${queEstandar.charAt(0).toLowerCase()}${queEstandar.slice(1)}, para ${oferta.maxUsos === 1 ? '1 cuenta' : `${oferta.maxUsos} cuentas`}, ${oferta.dias === 1 ? '1 día' : `${oferta.dias} días`}`;

  if (hecho !== null) {
    const propuesta = linkPropuesta(hecho.codigo, idioma);
    const audiencia = linkCorto(hecho.corto, idioma);
    const fila = (titulo: string, ayuda: string, url: string) => (
      <div class="cupones-grupo medio-link">
        <span class="cupones-titulo">{titulo}</span>
        <div class="cupones-fila">
          <code>{url.replace(/^https:\/\//, '')}</code>
          <button type="button" class="cupones-boton2" onClick={() => void copiarLink(url)}>
            {copiado === url ? 'Copiado ✓' : 'Copiar'}
          </button>
        </div>
        <span class="cupones-ayuda">{ayuda}</span>
      </div>
    );
    return (
      <>
        <div class="cupones-velo" onClick={onCerrar} />
        <section class="cupones-hoja" role="dialog" aria-modal="true" aria-labelledby="medio-titulo">
          <h2 id="medio-titulo">Listo: {hecho.codigo}</h2>
          <p class="cupones-ayuda">
            El cupón de {socio.trim()} ya está creado{logo !== null ? ', con su logo' : ''}. La imagen del link se sube sola en unos segundos.
          </p>
          {fila('Para mandarle al medio', 'La propuesta, con los datos reales de su cupón.', propuesta)}
          {fila('Para su audiencia', 'El link corto del cupón: quien entra ve «Te invita…» arriba de la web.', audiencia)}
          {hecho.conductor !== null &&
            fila(`Para el influencer (${hecho.conductor.codigo})`, `Su pack Node sin costo${usosConductor === 1 ? '' : `, para ${usosConductor} personas`}: entra por este link y lo activa al comprar el plan.`, linkCorto(hecho.conductor.corto, idioma))}
          <a class="cupones-principal medio-abrir" href={propuesta} target="_blank" rel="noopener">
            Abrir la propuesta
          </a>
          <button type="button" class="cupones-accion" onClick={onCerrar}>
            Cerrar
          </button>
        </section>
      </>
    );
  }

  return (
    <>
      <div class="cupones-velo" onClick={onCerrar} />
      <section class="cupones-hoja" role="dialog" aria-modal="true" aria-labelledby="medio-titulo">
        <h2 id="medio-titulo">Cupón para un medio</h2>
        <p class="cupones-ayuda">Un podcast, un canal o un medio con su propio cupón y su link. Se crea todo con una sola passkey.</p>
        <div class="cupones-grupo">
          <label for="medio-nombre">Nombre del medio</label>
          <input id="medio-nombre" type="text" maxLength={60} placeholder="Ej.: Bitcoin Podcast" value={socio} onInput={(e) => setSocio((e.currentTarget as HTMLInputElement).value)} />
        </div>
        <div class="cupones-grupo">
          <label for="medio-codigo">Código</label>
          <input
            id="medio-codigo"
            type="text"
            class="cupones-codigo-campo"
            maxLength={20}
            autocomplete="off"
            autocapitalize="characters"
            spellcheck={false}
            placeholder="BITCOINPODCAST"
            value={c}
            onInput={(e) => {
              setCodigoTocado(true);
              setCodigo((e.currentTarget as HTMLInputElement).value);
            }}
          />
          <span class="cupones-ayuda">{repetido ? `Ya existe un cupón ${c}: elegí otro.` : `Sale del nombre y se puede cambiar. Va en el link de la propuesta: regalalebitcoin.com/medios/${c || 'CODIGO'}.`}</span>
        </div>
        <div class="cupones-grupo">
          <label for="medio-logo">Logo (opcional)</label>
          <input id="medio-logo" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(e) => setArchivo((e.currentTarget as HTMLInputElement).files?.[0] ?? null)} />
          <label class="cupones-check">
            <input type="checkbox" checked={quitarFondo} onChange={(e) => setQuitarFondo((e.currentTarget as HTMLInputElement).checked)} />
            Quitar el fondo
          </label>
          {logo !== null && (
            <span class="cupones-ayuda">
              {logo.sinFondo ? 'Le saqué el fondo y lo recorté.' : quitarFondo ? 'No tenía un fondo liso: lo recorté.' : 'Lo recorté.'}
              {logo.placa && ' Es claro: va sobre una plaquita oscura para que se vea.'}
            </span>
          )}
        </div>
        {vista !== null && <img class="cupones-logo-vista" src={vista} alt="Cómo se ve el cupón al compartirlo" />}
        <div class="cupones-grupo">
          <label for="medio-link">Link a su sitio (opcional)</label>
          <input id="medio-link" type="url" maxLength={300} placeholder="https://…" value={link} onInput={(e) => setLink((e.currentTarget as HTMLInputElement).value)} />
          <span class="cupones-ayuda">El nombre y el logo de la franja «Te invita…» llevan ahí. Solo https.</span>
        </div>
        <div class="cupones-grupo">
          <span class="cupones-titulo">Idioma de los links</span>
          <div class="cupones-chips" role="group" aria-label="Idioma de los links">
            {IDIOMAS.map((i) => (
              <button key={i.id} type="button" class="cupones-chip" aria-pressed={idioma === i.id} onClick={() => setIdioma(i.id)}>
                {i.texto}
              </button>
            ))}
          </div>
        </div>
        <div class="cupones-estandar">
          <span>
            Oferta estándar: <b>{estandarTexto}</b>.
          </span>
          <button type="button" class="cupones-accion" disabled={busy} onClick={() => cargarOferta(oferta)}>
            Volver a la estándar
          </button>
        </div>
        <CamposCondiciones k={k} set={setK} />
        <CamposVigencia desde={desde} hasta={hasta} setDesde={setDesde} setHasta={setHasta} />
        <div class="cupones-grupo">
          <label for="medio-usos">Cuántas personas pueden usarlo</label>
          <input id="medio-usos" type="number" min={1} max={100000} inputMode="numeric" value={usos} onInput={(e) => setUsos(Math.floor(Number((e.currentTarget as HTMLInputElement).value)))} />
          <span class="cupones-ayuda">Es un cupón abierto: cada cuenta lo puede usar una vez.</span>
        </div>
        <button type="button" class="cupones-accion" disabled={busy} onClick={() => void guardarEstandar()}>
          Guardar esto como oferta estándar
        </button>
        <div class="cupones-grupo">
          <label class="cupones-check">
            <input type="checkbox" checked={conConductor} onChange={(e) => setConConductor((e.currentTarget as HTMLInputElement).checked)} />
            Crear también el del influencer: pack Node gratis
          </label>
          {conConductor && (
            <div class="cupones-fila">
              <label class="cupones-ayuda">
                Código
                <input
                  type="text"
                  class="cupones-codigo-campo"
                  maxLength={20}
                  autocomplete="off"
                  spellcheck={false}
                  value={cc}
                  onInput={(e) => setCodigoConductor((e.currentTarget as HTMLInputElement).value)}
                />
              </label>
              <label class="cupones-ayuda">
                Usos
                <input type="number" min={1} max={1000} inputMode="numeric" value={usosConductor} onInput={(e) => setUsosConductor(Math.floor(Number((e.currentTarget as HTMLInputElement).value)))} />
              </label>
            </div>
          )}
          <span class="cupones-ayuda">Para quien conduce o recomienda: su propio cupón con un pack Node (10 regalos y 1 lista) sin costo, el que promete la propuesta. Misma vigencia, pocos usos.</span>
        </div>
        {aviso !== '' && <p class="cupones-ayuda" role="status">{aviso}</p>}
        <div class="cupones-error" role="alert">
          {error}
        </div>
        <button type="button" class="cupones-principal" disabled={busy} onClick={() => void crear()}>
          {busy ? 'Confirmá con tu passkey…' : 'Crear cupón del medio'}
        </button>
      </section>
    </>
  );
}

function Hoja({
  existentes,
  onCerrar,
  onCreado,
  onLote,
}: {
  existentes: string[];
  onCerrar: () => void;
  onCreado: (codigo: string) => Promise<void>;
  onLote: (nombre: string, creados: Array<{ codigo: string; email: string | null }>) => Promise<void>;
}) {
  const [para, setPara] = useState<Para>('todos');
  const [email, setEmail] = useState('');
  const [nombreLote, setNombreLote] = useState('');
  const [prefijo, setPrefijo] = useState('');
  const [conMails, setConMails] = useState(true);
  const [csv, setCsv] = useState('');
  const [cantidadLote, setCantidadLote] = useState(50);
  const [codigo, setCodigo] = useState('');
  const [k, setK] = useState<Condiciones>({ conDescuento: true, conCreditos: false, planes: [], pct: 21, regalos: 5, listas: 0, ocasiones: [] });
  const [desde, setDesde] = useState(isoDia(hoy()));
  const [hasta, setHasta] = useState(() => {
    const d = hoy();
    d.setMonth(d.getMonth() + 1);
    return isoDia(d);
  });
  const [usos, setUsos] = useState(100);
  const [nota, setNota] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const borrador = borradorDe(k);
  const generar = () => {
    const a = crypto.getRandomValues(new Uint32Array(8));
    setCodigo(Array.from(a, (n) => ALFABETO[n % ALFABETO.length]).join(''));
  };
  const mails = mailsDe(csv);
  const leerArchivo = (input: HTMLInputElement) => {
    const file = input.files?.[0];
    if (file === undefined) return;
    if (file.size > 2_000_000) return setError('El archivo es muy grande (hasta 2 MB).');
    void file.text().then(setCsv);
  };
  const validar = (): string => {
    const c = codigo.trim().toUpperCase();
    if (para === 'lote') {
      if (nombreLote.trim() === '') return 'Poné un nombre para el lote.';
      if (!/^[A-Z0-9]{0,12}$/.test(prefijo.trim().toUpperCase())) return 'El prefijo va sin espacios: hasta 12 letras o números.';
      if (conMails && mails.length === 0) return 'No encontramos mails: subí el CSV o pegá la lista.';
      if (conMails && mails.length > 2000) return `Son ${mails.length} mails: el máximo por lote es 2000.`;
      if (!conMails && !(cantidadLote >= 1 && cantidadLote <= 2000)) return 'La cantidad de cupones va de 1 a 2000.';
    } else {
      if (!/^[A-Z0-9]{4,20}$/.test(c)) return 'El código tiene que tener de 4 a 20 letras o números, sin espacios.';
      if (existentes.includes(c)) return `Ya existe un cupón ${c}. Elegí otro código.`;
      if (para === 'mail' && mailsDe(email).length !== 1) return 'Escribí un mail.';
    }
    const errK = errorCondiciones(k) || errorVigencia(desde, hasta);
    if (errK !== '') return errK;
    if (para === 'todos' && !(usos >= 1)) return 'Poné al menos 1 persona.';
    return '';
  };
  const crear = async () => {
    const err = validar();
    if (err !== '') return setError(err);
    setBusy(true);
    setError('');
    const c = codigo.trim().toUpperCase();
    const condiciones = {
      descuento: borrador.descuento,
      productos: [...borrador.productos],
      da: borrador.da,
      desde: new Date(`${desde}T00:00:00`).toISOString(),
      hasta: finDelDia(hasta).toISOString(),
      nota,
    };
    try {
      if (para === 'lote') {
        const lote = { ...condiciones, nombre: nombreLote.trim(), prefijo: prefijo.trim().toUpperCase() };
        const r = await conPasskey(() => api.adminCreateBatch(conMails ? { ...lote, emails: mails } : { ...lote, cantidad: cantidadLote }));
        await onLote(lote.nombre, r.cupones);
        return;
      }
      await conPasskey(() => api.adminCreateCoupon({ ...condiciones, codigo: c, maxUsos: para === 'mail' ? 1 : usos, ...(para === 'mail' ? { email: mailsDe(email)[0] as string } : {}) }));
      await onCreado(c);
    } catch (e) {
      setError(errorTexto(e));
    } finally {
      setBusy(false);
    }
  };
  const que = `${queDa(borrador).charAt(0).toLowerCase()}${queDa(borrador).slice(1)}`;
  const n = conMails ? mails.length : cantidadLote;
  const resumen =
    para === 'lote'
      ? [`Lote «${nombreLote.trim() || 'sin nombre'}»: ${n === 1 ? '1 cupón' : `${n} cupones`} de un solo uso${conMails ? ', uno por mail' : ''}, cada uno con su link de invitación: ${que}`]
      : [`${codigo.trim().toUpperCase() || 'Tu código'}: ${que}`];
  if (desde !== '' && hasta !== '') resumen.push(`del ${fechaCorta(`${desde}T00:00:00`)} al ${fechaCorta(`${hasta}T00:00:00`)}`);
  if (para === 'mail') resumen.push(`solo para ${email.trim() || 'ese mail'}, una vez`);
  else if (para === 'todos' && usos >= 1) resumen.push(`para ${usos === 1 ? '1 persona' : `hasta ${usos} personas`}`);

  return (
    <>
      <div class="cupones-velo" onClick={onCerrar} />
      <section class="cupones-hoja" role="dialog" aria-modal="true" aria-labelledby="hoja-titulo">
        <h2 id="hoja-titulo">Nuevo cupón</h2>
        <div class="cupones-grupo">
          <span class="cupones-titulo">¿Para quién?</span>
          <div class="cupones-segmento tres" role="group" aria-label="¿Para quién?">
            {(
              [
                ['todos', 'Cualquiera'],
                ['mail', 'Un mail'],
                ['lote', 'Lote'],
              ] as const
            ).map(([p, nombre]) => (
              <button key={p} type="button" aria-pressed={para === p} onClick={() => setPara(p)}>
                {nombre}
              </button>
            ))}
          </div>
          <span class="cupones-ayuda">
            {para === 'todos'
              ? 'Un código para compartir: lo usa quien lo tenga, una vez por cuenta.'
              : para === 'mail'
                ? 'Solo lo puede usar la cuenta con ese mail, una vez. Si todavía no tiene cuenta, sirve cuando la cree.'
                : 'Muchos cupones de un solo uso, cada uno con su link de invitación. Al crearlo baja un CSV con mail, código y link.'}
          </span>
        </div>
        {para === 'mail' && (
          <div class="cupones-grupo">
            <label for="cupon-mail">Mail</label>
            <input id="cupon-mail" type="text" inputMode="email" autocomplete="off" spellcheck={false} placeholder="nombre@ejemplo.com" value={email} onInput={(e) => setEmail((e.currentTarget as HTMLInputElement).value)} />
          </div>
        )}
        {para === 'lote' && (
          <>
            <div class="cupones-grupo">
              <label for="lote-nombre">Nombre del lote</label>
              <input id="lote-nombre" type="text" maxLength={80} placeholder="Amigos del meetup" value={nombreLote} onInput={(e) => setNombreLote((e.currentTarget as HTMLInputElement).value)} />
            </div>
            <div class="cupones-grupo">
              <label for="lote-prefijo">Prefijo de los códigos (opcional)</label>
              <input
                id="lote-prefijo"
                type="text"
                class="cupones-codigo-campo"
                maxLength={12}
                autocomplete="off"
                autocapitalize="characters"
                spellcheck={false}
                placeholder="MEETUP"
                value={prefijo}
                onInput={(e) => setPrefijo((e.currentTarget as HTMLInputElement).value)}
              />
              <span class="cupones-ayuda">Cada código es el prefijo más 8 letras o números al azar, por ejemplo {prefijo.trim().toUpperCase() || 'MEETUP'}K7Q2HX9M.</span>
            </div>
            <div class="cupones-grupo">
              <span class="cupones-titulo">Códigos</span>
              <div class="cupones-segmento" role="group" aria-label="Códigos">
                <button type="button" aria-pressed={conMails} onClick={() => setConMails(true)}>
                  Uno por mail (CSV)
                </button>
                <button type="button" aria-pressed={!conMails} onClick={() => setConMails(false)}>
                  Sueltos
                </button>
              </div>
            </div>
            {conMails ? (
              <div class="cupones-grupo">
                <label for="lote-csv">Mails</label>
                <input type="file" accept=".csv,.txt,text/csv,text/plain" aria-label="Subir CSV" onChange={(e) => leerArchivo(e.currentTarget as HTMLInputElement)} />
                <textarea id="lote-csv" rows={4} placeholder="O pegá los mails acá, uno por renglón o separados por comas" value={csv} onInput={(e) => setCsv((e.currentTarget as HTMLTextAreaElement).value)} />
                <span class="cupones-ayuda">
                  {mails.length === 0 ? 'Del CSV se toma todo lo que tenga forma de mail; lo demás se ignora.' : `${mails.length === 1 ? '1 mail' : `${mails.length} mails`} sin repetir. Pueden ser de personas que todavía no tienen cuenta: el código queda esperando ese mail.`}
                </span>
              </div>
            ) : (
              <div class="cupones-grupo">
                <label for="lote-cantidad">Cuántos cupones</label>
                <input id="lote-cantidad" type="number" min={1} max={2000} inputMode="numeric" value={cantidadLote} onInput={(e) => setCantidadLote(Math.floor(Number((e.currentTarget as HTMLInputElement).value)))} />
              </div>
            )}
          </>
        )}
        {para !== 'lote' && (
        <div class="cupones-grupo">
          <label for="cupon-codigo">Código</label>
          <div class="cupones-fila">
            <input
              id="cupon-codigo"
              type="text"
              class="cupones-codigo-campo"
              maxLength={20}
              autocomplete="off"
              autocapitalize="characters"
              spellcheck={false}
              placeholder="NAVIDAD21"
              value={codigo}
              onInput={(e) => setCodigo((e.currentTarget as HTMLInputElement).value)}
            />
            <button type="button" class="cupones-boton2" onClick={generar}>
              Generar
            </button>
          </div>
          <span class="cupones-ayuda">Letras y números, de 4 a 20. Mayúsculas o minúsculas da igual.</span>
        </div>
        )}
        <CamposCondiciones k={k} set={setK} />
        <CamposVigencia desde={desde} hasta={hasta} setDesde={setDesde} setHasta={setHasta} />
        {para === 'todos' && (
        <div class="cupones-grupo">
          <label for="cupon-usos">Cuántas personas pueden usarlo</label>
          <input id="cupon-usos" type="number" min={1} max={100000} inputMode="numeric" value={usos} onInput={(e) => setUsos(Math.floor(Number((e.currentTarget as HTMLInputElement).value)))} />
          <span class="cupones-ayuda">Cada cuenta lo puede usar una sola vez.</span>
        </div>
        )}
        <div class="cupones-grupo">
          <label for="cupon-nota">Nota interna</label>
          <textarea id="cupon-nota" maxLength={140} placeholder="Para qué es, dónde se repartió…" value={nota} onInput={(e) => setNota((e.currentTarget as HTMLTextAreaElement).value)} />
        </div>
        <div class="cupones-resumen" aria-live="polite">
          {resumen.join(', ')}.
        </div>
        <div class="cupones-error" role="alert">
          {error}
        </div>
        <button type="button" class="cupones-principal" disabled={busy} onClick={() => void crear()}>
          {busy ? 'Confirmá con tu passkey…' : para === 'lote' ? 'Crear lote y bajar CSV' : 'Crear cupón'}
        </button>
      </section>
    </>
  );
}
