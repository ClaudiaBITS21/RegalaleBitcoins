# Handoff 2/12/2026: SEO de Regalale Bitcoin (bloques 1 a 3)

Estado: EN CURSO. Bloque 1 en este PR; bloques 2 y 3 a continuación.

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
título, descripción y canonical ya puestos. Aislar lo que solo existe en el navegador.

## Bloque 3: idioma en la URL

`/en/`, `/pt/` e `/it/` para inglés, portugués e italiano; español sin prefijo. `hreflang` entre las
cuatro, el selector cambia de dirección y el sitemap lleva las cuatro.

## Depende de la responsable (fuera del código)

- **Dominio viejo `regalalebitcoins.com` (AWS Route 53):** redirigirlo a `regalalebitcoin.com`.
  La forma más simple: en Route 53, un registro que apunte a un redireccionamiento (S3 o
  CloudFront con redirección 301 a `https://regalalebitcoin.com`), o pasar el dominio a Firebase
  Hosting como dominio extra con «Redirigir a regalalebitcoin.com».
- **Google Search Console:** verificar `regalalebitcoin.com` (registro TXT en Metaregistrar) y
  enviar `https://regalalebitcoin.com/sitemap.xml`.
