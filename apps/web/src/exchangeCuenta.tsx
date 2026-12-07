import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { ApiFailure } from './api.ts';
import { accountApi, type OwnExchange } from './account.ts';
import { prepareLogo } from './cuponLogo.ts';
import type { Key } from './i18n/index.ts';
import { useSignedIn } from './sesion.ts';
import { PaisesPicker } from './PaisesPicker.tsx';
import { PreguntaRecomendar, VenderExchange } from './exchangeVender.tsx';
import { Button, Notice, SiteFooter, SiteHeader, useI18n } from './ui.tsx';

// La cuenta de un exchange (plan de exchanges, 29/11; handoff «link de invitación, versión
// gratis»). Crea su usuario como cualquiera, carga nombre, logo, link de compra y países, ve cómo
// queda y pide la activación. Hasta que la responsable la aprueba desde el admin, nada es público.
// Debajo, la vidriera de la versión paga: sin precios ni fechas, con «Me interesa».

const SHOWCASE = ['vender', 'numeros', 'masivos', 'creditos', 'pagina', 'tarjetas'] as const;

const GANA = [1, 2, 3, 4] as const;
const PASOS = [1, 2, 3, 4] as const;

function Check() {
  return (
    <svg class="custodia-marca" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  );
}

/** La página con el formato de las landings (como /empresas): naranja arriba, secciones y, al final, el alta. */
function ExchangeShell({ testnet, children }: { testnet: boolean; children: ComponentChildren }) {
  const { t, lang } = useI18n();
  useEffect(() => {
    document.title = `${t('ex.landing.kicker')} · Regalale Bitcoin`;
  }, [lang]);
  return (
    <div class="pagina pagina-home pagina-porque pagina-custodia">
      {testnet && (
        <p class="aviso-red" role="note">
          {t('red.prueba')}
        </p>
      )}
      <section class="porque-hero">
        <div class="hero-contenido">
          <SiteHeader onOrange />
          <div class="porque-hero-texto">
            <p class="kicker kicker-tinta">{t('ex.landing.kicker')}</p>
            <h1>{t('ex.landing.titulo')}</h1>
            <p class="bajada">{t('ex.landing.bajada')}</p>
            <a class="boton boton-primario boton-grande" href="#alta">
              {t('ex.landing.cta')}
            </a>
          </div>
        </div>
      </section>
      <main class="home-secciones">
        <section class="seccion" aria-labelledby="ex-gana">
          <h2 id="ex-gana">{t('ex.gana.titulo')}</h2>
          <div class="custodia-listas">
            <article class="custodia-lista custodia-lista-si">
              <ul>
                {GANA.map((n) => (
                  <li key={n}>
                    <Check />
                    <span>{t(`ex.gana.${n}` as Key)}</span>
                  </li>
                ))}
              </ul>
            </article>
          </div>
        </section>
        <section class="seccion" aria-labelledby="ex-como">
          <h2 id="ex-como">{t('ex.como.titulo')}</h2>
          <ol class="custodia-pasos">
            {PASOS.map((n) => (
              <li class={`custodia-paso custodia-paso-${n}`} key={n}>
                <span class="custodia-paso-numero" aria-hidden="true">
                  {n}
                </span>
                <h3>{t(`ex.paso${n}.t` as Key)}</h3>
                <p>{t(`ex.paso${n}.d` as Key)}</p>
              </li>
            ))}
          </ol>
        </section>
        <section class="seccion exchange-alta" id="alta" aria-labelledby="ex-alta">
          <h2 id="ex-alta">{t('ex.cuenta.titulo')}</h2>
          {children}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

export function ExchangeAccountPage({ testnet }: { testnet: boolean }) {
  const { t, lang } = useI18n();
  const signedIn = useSignedIn();
  const [ex, setEx] = useState<OwnExchange | null>(null);
  const [countries, setCountries] = useState<readonly string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState('');
  const [link, setLink] = useState('');
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [logo, setLogo] = useState<{ png: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; key: Key } | null>(null);
  const [copied, setCopied] = useState(false);
  const [interest, setInterest] = useState<readonly string[]>([]);
  const [mail, setMail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);

  // Llegó con el link del mail (#acceso=…): se canjea y queda adentro, en esta misma página.
  useEffect(() => {
    const m = /^#acceso=([A-Za-z0-9_-]{43})$/.exec(window.location.hash);
    if (m === null) return;
    history.replaceState(null, '', window.location.pathname);
    void accountApi.redeemLink(m[1] as string).catch(() => setNotice({ kind: 'error', key: 'ex.cuenta.linkVencido' }));
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    void accountApi.exchange().then((r) => {
      setEx(r.exchange);
      setCountries(r.paises);
      if (r.exchange !== null) {
        setName(r.exchange.nombre);
        setLink(r.exchange.linkCompra);
        setPicked(r.exchange.paises);
      }
      setLoaded(true);
    });
  }, [signedIn]);

  if (!signedIn) {
    return (
      <ExchangeShell testnet={testnet}>
        <div class="exchange-cuenta">
          {/* Sin passkey ni 12 palabras: un exchange no guarda fondos acá. Entra y vuelve con un link al mail. */}
          {sentTo === null ? (
            <form
              class="exchange-form"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setNotice(null);
                try {
                  await accountApi.registerMail(mail.trim(), lang, 'exchange');
                  setSentTo(mail.trim());
                } catch {
                  setNotice({ kind: 'error', key: 'ex.cuenta.mailError' });
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label class="campo">
                <span>{t('ex.cuenta.mail')}</span>
                <input type="email" autocomplete="email" required value={mail} onInput={(e) => setMail((e.currentTarget as HTMLInputElement).value)} />
              </label>
              <small class="texto-suave">{t('ex.cuenta.mailAyuda')}</small>
              {notice !== null && <Notice kind={notice.kind}>{t(notice.key)}</Notice>}
              <Button type="submit" disabled={busy || mail.trim() === ''}>
                {t('ex.cuenta.mailBoton')}
              </Button>
            </form>
          ) : (
            <Notice kind="ok">{t('ex.cuenta.mailEnviado', { mail: sentTo })}</Notice>
          )}
        </div>
      </ExchangeShell>
    );
  }
  if (!loaded) return <ExchangeShell testnet={testnet}><p class="texto-suave">{t('reclamo.cargando')}</p></ExchangeShell>;

  const logoUrl = logo?.url ?? (ex?.conLogo === true ? `/api/cuenta/exchange/logo.png?v=${encodeURIComponent(ex.linkCompra)}` : null);
  const previewName = name.trim() === '' ? t('ex.cuenta.ejemploNombre') : name.trim();

  const save = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const r = await accountApi.saveExchange({ nombre: name, linkCompra: link, paises: picked, ...(logo === null ? {} : { logo: logo.png }) });
      setEx(r.exchange);
      setLogo(null);
      setNotice({ kind: 'ok', key: 'ex.cuenta.guardado' });
    } catch {
      setNotice({ kind: 'error', key: 'ex.cuenta.error' });
    } finally {
      setBusy(false);
    }
  };
  const request = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await accountApi.requestExchange();
      setEx((e) => (e === null ? e : { ...e, estado: 'pendiente' }));
    } catch (e) {
      setNotice({ kind: 'error', key: e instanceof ApiFailure && e.code === 'falta_logo' ? 'ex.cuenta.faltaLogo' : 'ex.cuenta.error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ExchangeShell testnet={testnet}>
      <div class="exchange-cuenta">

        {ex !== null && (
          <Notice kind={ex.estado === 'activo' ? 'ok' : 'info'}>
            {t(`ex.cuenta.estado.${ex.estado}` as Key)}
            {ex.estado === 'activo' && ex.link !== null && (
              <>
                {' '}
                <strong class="mono">{ex.link}</strong>{' '}
                <button
                  type="button"
                  class="boton-texto"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(ex.link ?? '');
                      setCopied(true);
                    } catch {
                      // Queda a la vista para copiarlo a mano.
                    }
                  }}
                >
                  {t(copied ? 'ex.cuenta.copiado' : 'ex.cuenta.copiar')}
                </button>
              </>
            )}
          </Notice>
        )}
        {ex !== null && !ex.mailDelDominio && <Notice>{t('ex.cuenta.dominio')}</Notice>}

        <form
          class="exchange-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label class="campo">
            <span>{t('ex.cuenta.nombre')}</span>
            <input type="text" maxLength={40} value={name} onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} />
          </label>
          <label class="campo">
            <span>{t('ex.cuenta.link')}</span>
            <input type="url" inputMode="url" maxLength={300} placeholder="https://" value={link} onInput={(e) => setLink((e.currentTarget as HTMLInputElement).value)} />
          </label>
          <PaisesPicker all={countries} value={picked} onChange={setPicked} label={t('ex.cuenta.paises')} />
          {/* Argentina (handoff 7/12/2026): la CNV pide un convenio; hasta firmarlo, ahí no se muestra. */}
          {picked.includes('AR') && (
            <div class="caja exchange-convenio">
              <strong>{t('ex.cuenta.ar.titulo')}</strong>
              <p>{t('ex.cuenta.ar.texto')}</p>
              {ex?.convenioAr == null && <small class="texto-suave">{t('ex.cuenta.ar.falta')}</small>}
            </div>
          )}
          <div class="campo">
            <span>{t('ex.cuenta.logo')}</span>
            <label class="boton boton-contorno">
              {t(logoUrl === null ? 'ex.cuenta.logoSubir' : 'ex.cuenta.logoCambiar')}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                class="visualmente-oculto"
                onChange={async (e) => {
                  const input = e.currentTarget as HTMLInputElement;
                  const file = input.files?.[0];
                  input.value = '';
                  if (file === undefined) return;
                  const prepared = await prepareLogo(file, true).catch(() => null);
                  if (prepared === null) setNotice({ kind: 'error', key: 'ex.cuenta.error' });
                  else setLogo({ png: prepared.png, url: prepared.url });
                }}
              />
            </label>
          </div>

          {/* Vista previa con los mismos componentes que la web: la franja y el bloque de comprar. */}
          <h2 class="exchange-vista-titulo">{t('ex.cuenta.vista')}</h2>
          <p class="texto-suave">{t('ex.cuenta.vistaAyuda')}</p>
          <div class="exchange-vista">
            <p class="exchange-vista-donde">{t('ex.cuenta.vistaFranja')}</p>
            <p class="franja-exchange">
              {logoUrl !== null && <img class="exchange-logo" src={logoUrl} alt="" />}
              <span>{t('exchange.franja', { exchange: previewName })}</span>
            </p>
          </div>
          <div class="exchange-vista">
            <p class="exchange-vista-donde">{t('ex.cuenta.vistaComprar')}</p>
            <div class="caja exchange-comprar">
              {logoUrl !== null && <img class="exchange-logo" src={logoUrl} alt="" />}
              <p>{t('exchange.franja', { exchange: previewName })}</p>
              <span class="boton boton-primario">{t('exchange.comprar', { exchange: previewName })}</span>
            </div>
          </div>
          {/* «Vendelos» (1/12/2026): lo ve quien recibe, así que tiene su propia línea de dónde. La
              pregunta a quien regala y las dos variantes, con el mismo componente de la sección. */}
          <div class="exchange-vista">
            <p class="exchange-vista-donde">{t('ex.cuenta.vistaVender')}</p>
            {ex?.plus !== true && <small class="texto-suave">{t('ex.cuenta.vistaPlus')}</small>}
            <p class="exchange-vista-donde">{t('ex.cuenta.vistaPregunta')}</p>
            <PreguntaRecomendar nombre={previewName} value={null} />
            <p class="exchange-vista-donde">{t('ex.cuenta.vistaSi')}</p>
            <VenderExchange variante="si" nombre={previewName} logo={logoUrl} link={null} de={t('ex.cuenta.vistaEjemplo')} />
            <p class="exchange-vista-donde">{t('ex.cuenta.vistaNo')}</p>
            <VenderExchange variante="no" nombre={previewName} logo={logoUrl} link={null} de={t('ex.cuenta.vistaEjemplo')} />
          </div>

          {ex !== null && (ex.estado === 'activo' || ex.estado === 'pausado') && <small class="texto-suave">{t('ex.cuenta.cambio')}</small>}
          {notice !== null && <Notice kind={notice.kind}>{t(notice.key)}</Notice>}
          <Button type="submit" disabled={busy}>
            {t('ex.cuenta.guardar')}
          </Button>
          {ex !== null && ex.estado === 'borrador' && (
            <Button kind="contorno" disabled={busy} onClick={() => void request()}>
              {t('ex.cuenta.pedir')}
            </Button>
          )}
        </form>

        {ex !== null && (
          <section class="exchange-vidriera" aria-labelledby="ex-vidriera">
            <h2 id="ex-vidriera">{t('ex.vidriera.titulo')}</h2>
            <p class="texto-suave">{t('ex.vidriera.bajada')}</p>
            <article class="custodia-lista">
              <ul>
                {SHOWCASE.map((f) => (
                  <li key={f}>
                    <span>{t(`ex.vidriera.${f}` as Key)}</span>
                    {interest.includes(f) ? (
                      <small class="texto-suave">{t('ex.vidriera.avisado')}</small>
                    ) : (
                      <button
                        type="button"
                        class="boton-texto"
                        onClick={() => {
                          setInterest((i) => [...i, f]);
                          void accountApi.exchangeInterest(f).catch(() => undefined);
                        }}
                      >
                        {t('ex.vidriera.interes')}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </article>
          </section>
        )}
      </div>
    </ExchangeShell>
  );
}
