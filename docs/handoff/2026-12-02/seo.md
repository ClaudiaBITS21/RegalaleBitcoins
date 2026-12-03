# Handoff 2/12/2026: SEO de Regalale Bitcoin (bloques 1 a 3)

Estado: INTEGRADO (bloque 1 en c44c643, bloque 2 en 266af42, bloque 3 en 809b8a9; pendientes del 3/12 en el PR «SEO: pendientes»). Quedan los dos puntos de la responsable del final.

Sale del documento de la responsable «SEO de Regalale Bitcoin: qué cambia y cuánto lleva» (1/12/2026),
que pidió armarlo e implementarlo el 2/12. No cambia el diseño ni los flujos de fondos.

## Decisión

- **Una sola URL en español, con vos** (recomendación del documento, aceptada el 2/12). El tú sigue
  eligiéndose solo en el navegador, sin URL propia: Google indexa el vos y quien entra desde fuera
  del Río de la Plata ve tú apenas carga la página.

## Bloque 1: archivos y configuración

- `robots.txt` y `sitemap.xml` generados en el build (`apps/web/vite.config.ts`). En mainnet se
  indexa todo salvo `/api/`; la red de prueba no se indexa (`Disallow: /`).
- Una sola tabla de rutas (`apps/web/src/rutas.ts`): páginas públicas (sitemap e índice), privadas
  (noindex: regalos, listas, cupones, panel, admin…) y el resto, que no existe.
- 404 real: Firebase manda a la web solo las rutas que existen; lo demás recibe `404.html` (la
  misma web, que muestra «No encontramos esta página»). Un test controla que `firebase.json` y la
  tabla coincidan.
- Título, descripción, URL canónica y `robots` por página (`apps/web/src/meta.ts`), en el idioma de
  quien lee. Los links de regalo y de cupón llevan además `X-Robots-Tag: noindex` desde la API.
- Datos estructurados (Organization y WebSite, JSON-LD) en `index.html`.
- `og:image` de mainnet pasa a `regalalebitcoin.com` (antes apuntaba a `web.app`).
- `regalalebitcoins.firebaseapp.com` también pasa a `regalalebitcoin.com`, como ya pasaba con
  `regalalebitcoins.web.app`.

## Bloque 2: prerender de las páginas públicas

HTML estático de cada página pública en el build (Preact a HTML, sin servidor nuevo), con su
título, descripción y canonical ya puestos.

- `apps/web/src/prerender.tsx` (entrada SSR de Vite) y `apps/web/scripts/prerender.mjs`, con
  `preact-render-to-string` 6.8.3 (solo para compilar, no llega a la web).
- Un navegador mínimo simulado (dirección, almacenamiento vacío, idioma es-AR); lo demás corre en
  efectos, que en el prerender no corren. Castellano con vos, sin datos de la API.
- La fecha es la del commit (o `SOURCE_DATE_EPOCH`): el año del pie y la ocasión de temporada salen
  iguales para el mismo commit. Probado: con otra fecha y otra zona horaria, el mismo HTML.
- `index.html` es la home ya dibujada; cada página pública tiene su `.html` y Firebase la sirve con
  una regla propia. La web vacía pasa a `app.html` (panel, regalos, listas…) y a `404.html`. La API
  toma `app.html` para los links de regalo, y `index.html` si la web nueva todavía no se publicó.
- En el navegador, la web vuelve a dibujar la página con el idioma, el trato y los datos de quien
  la abre.

## Bloque 3: idioma en la URL

`/en/`, `/pt/` e `/it/` para inglés, portugués e italiano; el castellano, sin prefijo. Solo las
páginas públicas tienen prefijo: el panel, los regalos, las listas y los cupones siguen como antes.

- **Sin prefijo, siempre castellano** (decisión de la responsable, 2/12/2026: «Español + aviso»),
  con vos o tú según la zona, como antes. A quien tiene el navegador en inglés, portugués o
  italiano y no eligió idioma, un aviso chico arriba, escrito en su idioma, le ofrece su versión
  (`apps/web/src/avisoIdioma.tsx`); se puede cerrar por la visita.
- Quien **eligió** un idioma con el selector, o llega con `?l=en` (links de cupones), pasa directo
  a su versión. El selector, en una página pública, cambia de dirección.
- Los links internos siguen el idioma de la visita: en el prerender se reescriben, y en el
  navegador un solo manejador de clics los lleva al prefijo (`apps/web/src/idiomaUrl.ts`).
- Cada página, prerenderizada en los cuatro idiomas (`en/por-que.html`…), con `<html lang>`, su
  canonical y los `hreflang` de las cuatro versiones (x-default: castellano). El sitemap lleva las
  44 direcciones con sus alternativas.
- Una dirección con prefijo que no es una página pública (`/en/panel`) es 404.

## Pendientes cerrados (3/12/2026)

Revisión de lo que faltaba después de los tres bloques:

- **Vista previa por página.** Cada página pública prerenderizada lleva su `og:title`,
  `og:description` y `og:url`, el `og:locale` de su idioma (`es_AR`, `en_US`, `pt_BR`, `it_IT`) con
  los otros como `og:locale:alternate`, y el texto alternativo de la imagen en su idioma
  (`seo.ogAlt`). La web vacía (links de regalo, listas, panel) sigue con la vista previa de siempre,
  igual para todos: un link de regalo no muestra para quién es ni cuánto. Solo en mainnet.
- **Datos estructurados por página.** Además de Organization y WebSite, cada página pública lleva
  su `WebPage` (dirección, nombre, descripción, idioma) y, salvo la home, un `BreadcrumbList`
  (inicio › página) en su idioma (`socialFor` en `apps/web/src/meta.ts`).
- **noindex sin JavaScript.** `app.html` y `404.html` traen `<meta name="robots" content="noindex">`
  escrito: un buscador que no corre JavaScript tampoco indexa el panel, las listas ni el 404. Si
  desde ahí se pasa a una página pública, la web lo saca.
- **Barra final.** `/por-que/`, `/en/precios/`… redirigen (301) a la dirección canónica sin barra,
  en vez de servir la web vacía (o un 404 en los idiomas con prefijo).
- **Fuentes precargadas.** DM Sans 400 y Bricolage Grotesque 800 se piden junto con el HTML: el
  texto ya viene dibujado y así no cambia de letra mientras carga.

Queda como propuesta (no se hizo): el JavaScript de la web pesa 1,1 MB (373 kB comprimido) y un
tercio son los diccionarios de los cinco idiomas, que se cargan todos. Cargar solo el del idioma
de la visita lo bajaría bastante, pero toca cómo se traducen la tarjeta y el PDF del regalo (que
pueden ir en otro idioma que la pantalla), así que conviene hacerlo aparte y con cuidado.

Sin fechas (`lastmod`) en el sitemap, a propósito: la huella del sitio tiene que poder
reproducirse, y Google ignora un `lastmod` que no sea exacto.

## Depende de la responsable (fuera del código)

- **Dominio viejo `regalalebitcoins.com` (AWS Route 53):** redirigirlo a `regalalebitcoin.com`.
  La forma más simple: en Route 53, un registro que apunte a un redireccionamiento (S3 o
  CloudFront con redirección 301 a `https://regalalebitcoin.com`), o pasar el dominio a Firebase
  Hosting como dominio extra con «Redirigir a regalalebitcoin.com».
- **Google Search Console:** verificar `regalalebitcoin.com` (registro TXT en Metaregistrar) y
  enviar `https://regalalebitcoin.com/sitemap.xml`.
