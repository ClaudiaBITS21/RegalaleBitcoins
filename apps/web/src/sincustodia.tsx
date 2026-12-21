import { useEffect, useState } from 'preact/hooks';
import type { Key } from './i18n/index.ts';
import { ConMarca, SiteFooter, SiteHeader, useI18n } from './ui.tsx';

// Página "Sin custodia" (/sin-custodia): explica, sin jerga, por qué nosotros no podemos tocar
// los bitcoins de un regalo. Todo lo que dice tiene que seguir siendo cierto según
// docs/arquitectura.md y docs/derivacion.md: si cambia qué guarda el servidor (por ejemplo, el
// link guardado para envíos programados), hay que actualizar estos textos.

const STEPS = [1, 2, 3, 4] as const;

/** Lista de dos columnas: lo que sí (con tilde) y lo que no (con cruz). */
type ListKind = 'si' | 'cifrado' | 'no';

const MARKS: Readonly<Record<ListKind, string>> = {
  si: 'M5 12.5l4.5 4.5L19 7',
  // Un candado: lo cifrado solo lo abre quien tiene la llave.
  cifrado: 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z',
  no: 'M6 6l12 12M18 6L6 18',
};

/** Listas con marca (sí, cifrado o no), lado a lado en pantallas anchas. */
function Lists({ lists }: { lists: ReadonlyArray<{ kind: ListKind; title: Key; items: readonly Key[] }> }) {
  const { t } = useI18n();
  return (
    <div class={`custodia-listas custodia-listas-${lists.length}`}>
      {lists.map(({ kind, title, items }) => (
        <article class={`custodia-lista custodia-lista-${kind}`} key={kind}>
          <h3>{t(title)}</h3>
          <ul>
            {items.map((item) => (
              <li key={item}>
                <svg class="custodia-marca" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d={MARKS[kind]} />
                </svg>
                <span>{t(item)}</span>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  );
}

const REPO = 'https://github.com/ClaudiaBITS21/RegalaleBitcoins';

/**
 * "Comprobá que la página es la nuestra": la huella de esta versión (de /version.json, que arma
 * scripts/huella.mjs al compilar), cómo comprobarla afuera y la herramienta sin conexión.
 */
function Verify() {
  const { t } = useI18n();
  const [v, setV] = useState<{ commit: string; huella: string; herramienta: string | null } | null>(null);
  useEffect(() => {
    fetch('/version.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: unknown) => setV(j as typeof v))
      .catch(() => undefined);
  }, []);
  return (
    <>
      {/* La huella, los pasos y la herramienta van plegados para no cortar la lectura. */}
      <details class="desplegable" id="custodia-verificar">
        <summary>{t('custodia.verificar.mas')}</summary>
        <p>{t('custodia.verificar.p1')}</p>
        {v !== null && <p>{t('custodia.verificar.esta')}</p>}
        {v !== null && (
          <dl class="custodia-huella">
            <dt>{t('custodia.verificar.huella')}</dt>
            <dd>
              <code translate={false}>{v.huella}</code>
            </dd>
            <dt>{t('custodia.verificar.commit')}</dt>
            <dd>
              <a href={`${REPO}/commit/${v.commit}`} target="_blank" rel="noopener noreferrer">
                <code translate={false}>{v.commit.slice(0, 12)}</code>
              </a>
            </dd>
          </dl>
        )}
        <p>{t('custodia.verificar.p2')}</p>
        <ol>
          <li>
            {t('custodia.verificar.paso1')}{' '}
            <a href={`${REPO}/blob/main/docs/versiones.md`} target="_blank" rel="noopener noreferrer">
              docs/versiones.md
            </a>
          </li>
          <li>{t('custodia.verificar.paso2')}</li>
          <li>
            {t('custodia.verificar.paso3')}
            <pre translate={false}>
              <code>{`git clone ${REPO}
cd RegalaleBitcoins && git checkout ${v?.commit.slice(0, 12) ?? '<commit>'}
pnpm install --frozen-lockfile
pnpm build:mainnet`}</code>
            </pre>
          </li>
        </ol>
        <p class="texto-suave">{t('custodia.verificar.limite')}</p>
        <p class="texto-suave">{t('custodia.verificar.giftem')}</p>

        <h3>{t('custodia.offline.titulo')}</h3>
        <p>{t('custodia.offline.p1')}</p>
        <ul>
          <li>{t('custodia.offline.abrir')}</li>
          <li>{t('custodia.offline.recuperar')}</li>
        </ul>
        <p>
          <DownloadTool className="boton boton-contorno" label={t('custodia.offline.bajar')} />
        </p>
        {v?.herramienta != null && (
          <p>
            {t('custodia.offline.huella')} <code translate={false}>{v.herramienta}</code>
          </p>
        )}
        <p class="texto-suave">{t('custodia.offline.comprobar')}</p>
        <pre translate={false}>
          <code>{`sha256sum regalalebitcoin-sin-conexion.html        # Linux
shasum -a 256 regalalebitcoin-sin-conexion.html    # Mac
certutil -hashfile regalalebitcoin-sin-conexion.html SHA256   # Windows`}</code>
        </pre>
        <p class="texto-suave">{t('custodia.offline.usar')}</p>
      </details>
    </>
  );
}

/**
 * Link para bajar la herramienta sin conexión. El navegador la guarda en Descargas sin abrir nada,
 * así que se avisa en la página dónde quedó y cómo usarla (Claudia, 11/11/2026).
 */
function DownloadTool({ label, className, onDownload }: { label: string; className?: string; onDownload?: () => void }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  return (
    <>
      <a
        class={className}
        href="/herramienta-sin-conexion.html"
        download="regalalebitcoin-sin-conexion.html"
        onClick={() => {
          setDone(true);
          onDownload?.();
        }}
      >
        {label}
      </a>
      {done && (
        <span class="aviso-descarga" role="status">
          {t('custodia.abrir.bajada')}
        </span>
      )}
    </>
  );
}

/**
 * Abrir un regalo sin esta página (Claudia, 08/11/2026): lo principal es la herramienta sin conexión;
 * después, cualquier billetera que acepte passphrase.
 */
function OpenElsewhere() {
  const { t } = useI18n();
  const openTool = () => {
    // Además de bajarla, se abre el desplegable con cómo comprobar su huella.
    const d = document.getElementById('custodia-verificar') as HTMLDetailsElement | null;
    if (d !== null) d.open = true;
  };
  return (
    <details class="desplegable">
      <summary>{t('custodia.abrir.titulo')}</summary>
      <ol>
        <li>
          {t('custodia.abrir.paso1')}{' '}
          <DownloadTool label={t('custodia.abrir.bajar')} onDownload={openTool} />
        </li>
        <li>{t('custodia.abrir.paso2')}</li>
        <li>{t('custodia.abrir.paso3')}</li>
      </ol>
      <p>
        {t('custodia.abrir.regalaste')} <a href="/panel">{t('custodia.abrir.ver')}</a>
      </p>
      <p class="texto-suave">
        {t('custodia.abrir.sinWeb')}{' '}
        <a href={`${REPO}/releases/latest`} target="_blank" rel="noopener noreferrer">
          GitHub
        </a>
        . {t('custodia.abrir.sinWeb2')}
      </p>
    </details>
  );
}

/** Ilustración: un teléfono con la llave adentro y un candado. Decorativa. */
function PhoneKey() {
  return (
    <svg class="custodia-ilustracion" viewBox="0 0 240 240" fill="none" aria-hidden="true">
      <circle cx="198" cy="40" r="8" fill="#ffd23f" />
      <rect x="22" y="58" width="16" height="10" rx="3" fill="#4cc9f0" transform="rotate(-20 30 63)" />
      <circle cx="34" cy="190" r="6" fill="#ffffff" />
      <rect x="196" y="176" width="18" height="10" rx="3" fill="#ff5d8f" transform="rotate(25 205 181)" />
      <rect x="66" y="20" width="108" height="200" rx="22" fill="#ffffff" stroke="#1a1530" stroke-width="6" />
      <rect x="102" y="34" width="36" height="7" rx="3.5" fill="#1a1530" />
      <circle cx="120" cy="100" r="30" fill="#ffd23f" stroke="#1a1530" stroke-width="6" />
      <circle cx="120" cy="100" r="10" fill="#ffffff" stroke="#1a1530" stroke-width="5" />
      <path d="M120 130v58M120 158h16M120 176h12" stroke="#1a1530" stroke-width="7" stroke-linecap="round" />
    </svg>
  );
}

export function NoCustodyPage({ testnet }: { testnet: boolean }) {
  const { t, lang } = useI18n();

  useEffect(() => {
    document.title = `${t('custodia.titulo')} · ${t('marca')}`;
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
          <div class="custodia-hero-cuerpo">
            <div class="porque-hero-texto">
              <p class="kicker kicker-tinta">{t('custodia.titulo')}</p>
              <h1>{t('custodia.hero.titulo')}</h1>
              <p class="bajada">{t('custodia.hero.bajada')}</p>
            </div>
            <PhoneKey />
          </div>
        </div>
      </section>

      <main class="home-secciones">
        <section class="seccion" aria-labelledby="custodia-como">
          <h2 id="custodia-como">{t('custodia.como.titulo')}</h2>
          <ol class="custodia-pasos">
            {STEPS.map((n) => (
              <li class={`custodia-paso custodia-paso-${n}`} key={n}>
                <span class="custodia-paso-numero" aria-hidden="true">
                  {n}
                </span>
                <h3>{t(`custodia.paso${n}.t` as Key)}</h3>
                <p>{t(`custodia.paso${n}.d` as Key)}</p>
              </li>
            ))}
          </ol>
        </section>

        <section class="seccion" aria-labelledby="custodia-guardamos">
          <h2 id="custodia-guardamos">{t('custodia.guardamos.titulo')}</h2>
          {/* Qué vemos nosotros, qué está cifrado (solo lo abre quien tiene la llave) y qué no guardamos (Claudia, 08/11/2026). */}
          <Lists
            lists={[
              { kind: 'si', title: 'custodia.guardamos.abierto', items: ['custodia.guardamos.a1', 'custodia.guardamos.a2', 'custodia.guardamos.a3', 'custodia.guardamos.a4', 'custodia.guardamos.a5', 'custodia.guardamos.a6'] },
              { kind: 'cifrado', title: 'custodia.guardamos.cifrado', items: ['custodia.guardamos.c1', 'custodia.guardamos.c2', 'custodia.guardamos.c3', 'custodia.guardamos.c4'] },
              { kind: 'no', title: 'custodia.guardamos.no', items: ['custodia.guardamos.no1', 'custodia.guardamos.no2', 'custodia.guardamos.no3', 'custodia.guardamos.no4', 'custodia.guardamos.no5'] },
            ]}
          />
        </section>

        <section class="seccion" aria-labelledby="custodia-podemos">
          <h2 id="custodia-podemos">{t('custodia.podemos.titulo')}</h2>
          <Lists
            lists={[
              { kind: 'si', title: 'custodia.podemos.si', items: ['custodia.podemos.si1', 'custodia.podemos.si2', 'custodia.podemos.si3'] },
              { kind: 'no', title: 'custodia.podemos.no', items: ['custodia.podemos.no1', 'custodia.podemos.no2', 'custodia.podemos.no3', 'custodia.podemos.no4'] },
            ]}
          />
        </section>

        <section class="seccion" aria-labelledby="custodia-desaparece">
          <article class="historia custodia-bloque">
            <h2 id="custodia-desaparece">
              <ConMarca text={t('custodia.desaparece.titulo')} />
            </h2>
            <p>
              <ConMarca text={t('custodia.desaparece.p1')} />
            </p>
            <p>{t('custodia.desaparece.p2')}</p>
            <p>{t('custodia.desaparece.p3')}</p>
            <OpenElsewhere />
            <p>
              {t('custodia.desaparece.ayuda')}{' '}
              <a class="custodia-link" href="https://bitcoin.ar" target="_blank" rel="noopener noreferrer">
                bitcoin.ar
              </a>
              .
            </p>
          </article>
        </section>

        <section class="seccion" aria-labelledby="custodia-confianza">
          <article class="historia custodia-bloque">
            <h2 id="custodia-confianza">{t('custodia.confianza.titulo')}</h2>
            <p>{t('custodia.confianza.p1')}</p>
            <p>{t('custodia.confianza.cold')}</p>
            <p>{t('custodia.confianza.p2')}</p>
            <Verify />
          </article>
        </section>

        <section class="seccion" aria-labelledby="custodia-otra">
          <article class="custodia-otra">
            <p class="kicker kicker-tinta">{t('custodia.otra.kicker')}</p>
            <h2 id="custodia-otra">{t('custodia.otra.titulo')}</h2>
            <p>{t('custodia.otra.p1')}</p>
            <p>
              <strong>{t('custodia.otra.p2')}</strong>
            </p>
          </article>
        </section>

        <section class="porque-cta">
          <h2>{t('custodia.cta.titulo')}</h2>
          <p>{t('custodia.cta.texto')}</p>
          <a class="boton boton-primario boton-grande" href="/regalar">
            {t('home.regalar')}
          </a>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
