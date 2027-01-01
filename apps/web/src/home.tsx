import { useBitinEscena } from './bitin/config.ts';
import bitin3d from './bitin/bitin-hero-3d.webp';
import arbolNavidad from './bitin/arbol-navidad-portada.webp';
import camina from './bitin/bitin-camina.webp';
import { useEffect, useState } from 'preact/hooks';
import { choiceLabel, giveHref, type OccasionChoice, OccasionPicker } from './content/OccasionPicker.tsx';
import { ReasonsFan } from './content/ReasonsFan.tsx';
import { homeOccasion } from './content/temporadaHome.ts';
import { browserCountry } from './content/temporada.ts';
import type { OccasionKey } from './content/occasions.ts';
import { SiteFooter, SiteHeader, useI18n } from './ui.tsx';

// Home "Confeti" (docs/diseno/DISENO.md §2): hero naranja → ¿Qué festejamos? → Así de
// fácil → 21 razones → ¿Festejo grande? → pie.

function Confetti() {
  return (
    <>
      <svg class="confeti confeti-celu" viewBox="0 0 390 520" aria-hidden="true">
        <rect x="30" y="80" width="10" height="18" rx="3" fill="#ffd23f" transform="rotate(25 35 89)" />
        <rect x="320" y="60" width="10" height="18" rx="3" fill="#4cc9f0" transform="rotate(-30 325 69)" />
        <circle cx="350" cy="150" r="6" fill="#ffffff" />
        <circle cx="70" cy="190" r="5" fill="#ff5d8f" />
        <rect x="290" y="210" width="9" height="16" rx="3" fill="#ff5d8f" transform="rotate(40 294 218)" />
        <circle cx="200" cy="70" r="4" fill="#ffffff" />
        <rect x="110" y="40" width="9" height="16" rx="3" fill="#4cc9f0" transform="rotate(-15 114 48)" />
        <circle cx="25" cy="300" r="5" fill="#ffd23f" />
        <rect x="355" y="320" width="10" height="18" rx="3" fill="#ffd23f" transform="rotate(20 360 329)" />
        <circle cx="250" cy="120" r="5" fill="#ff5d8f" />
      </svg>
      <svg class="confeti confeti-compu" viewBox="0 0 1600 640" aria-hidden="true">
        <rect x="120" y="130" width="14" height="26" rx="4" fill="#ffd23f" transform="rotate(25 127 143)" />
        <rect x="1420" y="90" width="14" height="26" rx="4" fill="#4cc9f0" transform="rotate(-30 1427 103)" />
        <circle cx="1480" cy="300" r="8" fill="#ffffff" />
        <circle cx="230" cy="420" r="7" fill="#ff5d8f" />
        <rect x="1300" y="470" width="13" height="24" rx="4" fill="#ff5d8f" transform="rotate(40 1306 482)" />
        <circle cx="700" cy="90" r="6" fill="#ffffff" />
        <rect x="480" y="560" width="13" height="24" rx="4" fill="#4cc9f0" transform="rotate(-15 486 572)" />
        <circle cx="90" cy="560" r="7" fill="#ffd23f" />
        <rect x="1540" y="560" width="14" height="26" rx="4" fill="#ffd23f" transform="rotate(20 1547 573)" />
        <circle cx="1010" cy="60" r="7" fill="#ff5d8f" />
        <circle cx="860" cy="590" r="6" fill="#ffffff" />
        <rect x="330" y="70" width="12" height="22" rx="4" fill="#ffffff" transform="rotate(35 336 81)" />
      </svg>
    </>
  );
}

// Navidad y Reyes (content/temporadaHome.ts): copos y estrellas en vez de confeti.
function SeasonSky() {
  const snow = (x: number, y: number, r: number) => (
    <g transform={`translate(${x} ${y})`} stroke="#ffffff" stroke-width={r / 4} stroke-linecap="round">
      <path d={`M0 ${-r}V${r}M${-r * 0.87} ${-r / 2}L${r * 0.87} ${r / 2}M${-r * 0.87} ${r / 2}L${r * 0.87} ${-r / 2}`} />
    </g>
  );
  const star = (x: number, y: number, r: number) => (
    <path transform={`translate(${x} ${y})`} d={`M0 ${-r}L${r / 4} ${-r / 4} ${r} 0 ${r / 4} ${r / 4} 0 ${r}${-r / 4} ${r / 4}${-r} 0${-r / 4} ${-r / 4}Z`} fill="#ffd23f" />
  );
  return (
    <>
      <svg class="confeti confeti-celu" viewBox="0 0 390 520" aria-hidden="true">
        {snow(35, 90, 9)}
        {star(340, 120, 11)}
        <circle cx="350" cy="150" r="5" fill="#ffffff" />
        {snow(70, 190, 7)}
        {snow(294, 218, 8)}
        <circle cx="200" cy="70" r="4" fill="#ffffff" />
        {star(40, 400, 9)}
        <circle cx="25" cy="300" r="5" fill="#ffffff" />
        {snow(360, 329, 9)}
        <circle cx="250" cy="120" r="4" fill="#ffffff" />
      </svg>
      <svg class="confeti confeti-compu" viewBox="0 0 1600 640" aria-hidden="true">
        {snow(127, 143, 13)}
        {star(1450, 230, 16)}
        <circle cx="1480" cy="300" r="7" fill="#ffffff" />
        {snow(230, 420, 11)}
        {snow(1306, 482, 12)}
        <circle cx="700" cy="90" r="6" fill="#ffffff" />
        {snow(486, 572, 10)}
        <circle cx="90" cy="560" r="7" fill="#ffffff" />
        {star(1547, 573, 15)}
        {star(1180, 530, 12)}
        <circle cx="860" cy="590" r="6" fill="#ffffff" />
        {snow(336, 81, 10)}
      </svg>
    </>
  );
}

export function Home({ testnet }: { testnet: boolean }) {
  const { t, lang } = useI18n();
  const [occasion, setOccasion] = useState<OccasionChoice | null>(null);
  const steps = [1, 2, 3] as const;
  // La primera vista (incluido el HTML prerenderizado) es la portada habitual.
  // La ocasión local se resuelve en el navegador; no se persiste ni requiere un deploy.
  const [nearby, setNearby] = useState<OccasionKey | null>(null);
  useEffect(() => {
    const update = () => setNearby(homeOccasion(new Date(), browserCountry('INT')));
    update();
    const timer = window.setInterval(update, 60_000);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, []);
  const season = nearby === 'navidad' || nearby === 'reyes' ? nearby : null;
  const bitinHome = useBitinEscena('home');
  const bitinLista = useBitinEscena('homeLista');

  return (
    <div class="pagina pagina-home">
      {testnet && (
        <p class="aviso-red" role="note">
          {t('red.prueba')}
        </p>
      )}
      <section class={`hero hero-bitin${season === null ? "" : ` hero-bitin-${season}`}`}>
        <div class="hero-fondo">
          {season === null ? <Confetti /> : <SeasonSky />}
        </div>
        <div class="hero-contenido">
          <SiteHeader />
          <div class={`hero-cuerpo${bitinHome.visible ? '' : ' hero-sin-bitin'}`}>
            <div class="hero-texto">
              {season !== null && <p class="hero-temporada">{t(`home.${season}.kicker`)}</p>}
              <h1>{t(season === null ? 'home.titulo' : `home.${season}.titulo`)}</h1>
              <p class="bajada">{t(season === null ? 'home.bajada' : `home.${season}.bajada`)}</p>
              <div class="hero-botones">
                <a class="boton boton-primario boton-grande" href={nearby === null ? '/regalar' : giveHref({ key: nearby })}>
                  {season !== null ? t(`home.${season}.regalar`) : nearby !== null ? t('home.regalarPara', { ocasion: choiceLabel({ key: nearby }, lang) }) : t('home.regalar')}
                </a>
                <a class="boton boton-blanco" href="/abrir">
                  {t('home.reclamar')}
                </a>
              </div>
              <a class="link-lista" href="/listas/nueva">
                {t('home.lista')} →
              </a>
            </div>
            {bitinHome.visible && <div class="bitin-portada bitin-portada-3d">
              {season === 'navidad'
                ? <div class="bitin-portada-arbol" aria-hidden="true">
                    <img class="bitin-arbol-base" src={arbolNavidad} alt="" decoding="async" />
                    <img class="bitin-arbol-luces" src={arbolNavidad} alt="" decoding="async" />
                  </div>
                : <div class="bitin-portada-halo" aria-hidden="true" />}
              <img class="bitin-portada-personaje" src={bitin3d} alt="Bitín" width={640} height={640} decoding="async" />
              <div class="bitin-portada-globo">{bitinHome.texto()}</div>
            </div>}
          </div>
        </div>
      </section>

      <main class="home-secciones">
        <section class="seccion seccion-centrada">
          <h2>{t('home.festejamos')}</h2>
          <OccasionPicker value={occasion} onPick={setOccasion} />
          {occasion !== null && (
            <a class="boton boton-primario boton-grande boton-ancho" href={giveHref(occasion)}>
              {t('home.regalarPara', { ocasion: choiceLabel(occasion, lang) })}
            </a>
          )}
        </section>

        <section class="seccion" id="como">
          <h2 class="titulo-centrado">{t('home.facil')}</h2>
          <div class="pasos">
            {steps.map((n) => (
              <div class={`paso-home paso-home-${n}`} key={n}>
                <span class="paso-numero">{n}</span>
                <strong>{t(`home.paso${n}.t`)}</strong>
                <span>{t(`home.paso${n}.d`)}</span>
              </div>
            ))}
          </div>
        </section>

        <section class="razones" id="razones">
          <div class="razones-texto">
            <p class="kicker">{t('razones.kicker')}</p>
            <h2>{t('razones.titulo')}</h2>
            <p class="razones-ayuda">{t('razones.ayuda')}</p>
            <a class="link-porque" href="/por-que">
              {t('porque.verTodo')} →
            </a>
          </div>
          <ReasonsFan ctaHref="/regalar" />
          <p class="razones-aviso">{t('razones.aviso')}</p>
        </section>

        <section class={`seccion grande grande-bitin${bitinLista.visible ? '' : ' grande-bitin-sin-guia'}`}>
          {bitinLista.visible && <img src={camina} class="grande-bitin-figura" alt="" width={300} height={360} loading="lazy" />}
          <h2>{t('home.grande')}</h2>
          <p class="texto-suave">{t('home.grande.texto')}</p>
          <a class="boton boton-rosa" href="/listas/nueva">
            {t('home.grande.cta')}
          </a>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
