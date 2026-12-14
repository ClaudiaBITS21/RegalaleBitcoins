Estado: INTEGRADO en main (PR de integración del 14/12/2026; rama `cowork/giftem-bitcoin`, commit 7638096 y siguientes). Dominio conectado en Firebase Hosting por Rodolfo; OK para publicar del 14/12/2026.

# Handoff 10/12/2026: marca por idioma — «Gift’em Bitcoin» (inglés) y «Gift em Bitcoin» (portugués)

Pedido de Rodolfo del 10/12/2026, de madrugada: registró `giftembitcoin.com` y pidió armar la versión en inglés con ese nombre, usarlo también en portugués, hacer el logo acorde a la identidad y avanzar solo. Revisado contra `main` en 1ac324d. Destino en el repo: `docs/handoff/2026-12-10/gift-em-bitcoin.md`.

A diferencia de otros handoffs, **esto ya está implementado y probado en la rama `cowork/giftem-bitcoin`**. Este documento dice qué se decidió, qué cambió y qué queda abierto. No hay nada para implementar: lo que falta es el OK de Rodolfo, conectar el dominio y pasar la rama a `main`.

## Decisiones de Rodolfo

1. En **inglés** la marca es **Gift’em Bitcoin** (con el apóstrofo tipográfico ’). El logo es «Gift’em Bitcoin».
2. En **portugués** la marca es **Gift em Bitcoin** (tres palabras, sin apóstrofo). El logo es «Gift em Bitcoin».
3. El dominio de las dos es **giftembitcoin.com**.
4. En inglés se puede usar ese slang «a veces y con criterio» en los textos, por ejemplo en lugar de algún «them».
5. Castellano e italiano no cambian: «Regalale Bitcoin» (con tú, «Regálale Bitcoin»).

## Cómo quedó resuelto

### 1. Una tabla de marcas (`apps/web/src/marca.ts`)

`marcaDe(lang, trato)` devuelve nombre, palabras del logotipo, dominio que se muestra, sufijo de las imágenes y prefijo de los archivos para descargar. La API tiene la misma tabla para mails y vista previa (`apps/api/src/marca.ts`); un test controla que digan lo mismo. Los textos tienen la clave `marca`.

### 2. Logotipo

- Misma identidad: la caja de siempre, Bricolage Grotesque, parte liviana en 600 y BITCOIN en 800, mismos colores en las tres versiones (claro, naranja, oscuro).
- Inglés: `GIFT’EM` + `BITCOIN`, pegadas, como `REGALALE` + `BITCOIN`.
- Portugués: `GIFT EM BITCOIN`, con un espacio fino (0,2 em) entre palabras.
- En la cabecera y el pie es texto (`Wordmark` en `ui.tsx`). Para el media kit, los cupones, la imagen para compartir y los mails son curvas: `content/marca-trazos.ts`, generadas con `docs/diseno/marca-trazos.py` (con «REGALALE» reproduce los trazos que ya estaban).
- El isotipo, el ícono de la app y el favicon no llevan texto: son los mismos.

### 3. Dónde cambia el nombre (inglés y portugués)

- Cabecera, pie, título de la pestaña, textos (`en.ts`, `pt.ts`), comparativa.
- Vista previa al compartir: `og:site_name`, título, e imagen propia con el logotipo (`og-en.jpg`, `og-pt.jpg` y las de Navidad y Reyes; `node apps/e2e/imagenes-marca.ts`).
- App instalable: nombre y manifiesto propios (`site-en.webmanifest`, `site-pt.webmanifest`).
- Tarjeta para imprimir: «Made with ₿ giftembitcoin.com» según el idioma de quien recibe.
- Imagen para compartir el link de un regalo y cupones (ticket, imagen del cupón, texto para copiar).
- Mails: asunto y texto, logotipo de la franja (`mail/logo-naranja-en.png`, `-pt.png`), pie y **nombre del remitente** (la dirección es la misma). El remitente va con apóstrofo recto, «Gift'em Bitcoin», para no depender de cómo Resend codifique el encabezado.
- Datos para buscadores: `alternateName` con los dos nombres en la organización y el sitio.
- Media kit: capítulo nuevo «11 · En inglés y en portugués» y los logotipos de las dos marcas en Descargas (SVG y PNG).
- Política de privacidad: nombra los dos nombres y el dominio (versión del 10/12/2026). No cambia qué se guarda.

### 4. Textos en inglés

Repaso completo de `en.ts`, las 21 razones, la comparativa y los mails. El inglés ya estaba bien; cambios:

- La marca en todos lados (incluidas dos claves que todavía decían «RegalaleBitcoin» todo junto).
- Slang, en ocho lugares livianos y nunca en pasos de seguridad ni en lo legal:
  - Home: «Gift’em bitcoin in a couple of taps.», «This Christmas, gift’em bitcoin.», «For Three Kings Day, gift’em bitcoin.»
  - «All 21! Ready to gift’em?», «Shall we gift’em one?» (en «Why Bitcoin?» y en «Security»), «Your turn: gift’em bitcoin» (después de abrir un regalo).
  - «If you thought about giving them something, tell ’em what.»
- Criterio de escritura: con el verbo «gift» va pegado, como la marca («gift’em»); con otros verbos, como se escribe siempre («tell ’em»).
- «It's run since 2009 and never closed.» → «It's been running since 2009 and has never closed.»
- El aviso para quien tiene JavaScript apagado estaba en castellano en todos los idiomas: ahora va en el de la página.
- El pie decía «Delaware, EE.UU.» en todos los idiomas: ahora «Delaware, USA» / «Delaware, EUA».

En portugués solo cambió la marca: los títulos siguen diciendo «dê bitcoin de presente» («Gift em» no funciona como verbo).

### 5. giftembitcoin.com

Es **la puerta de entrada**, no otro sitio: quien entra pasa a `regalalebitcoin.com` en inglés, o en portugués si su navegador está en portugués (`entradaGiftem` en `marca.ts`, llamada desde `main.tsx`). Conserva la página, y el `#` de un link de regalo. Así las passkeys y lo guardado en el navegador siguen en un solo dominio. Los links reales (regalos, cupones, panel, exchanges) siguen siendo de `regalalebitcoin.com`.

### 6. Antes de publicar en mainnet (lo hace Rodolfo)

Las tarjetas, los cupones y la vista previa en inglés y portugués ya dicen `giftembitcoin.com`: si se publica sin el dominio conectado, esa dirección no abre.

1. Firebase Hosting, sitio `regalalebitcoins`: agregar `giftembitcoin.com` y `www.giftembitcoin.com`.
2. En el registrador: los registros que pida Firebase, y esperar el certificado.
3. SPF `v=spf1 -all` y DMARC `v=DMARC1; p=reject;` (el dominio no manda mails).
4. Activar la renovación automática.

Pasos completos y prueba en `docs/deploy.md`, sección «giftembitcoin.com».

### 7. Al publicar

- Poner el momento del deploy en `DISENO_VISTA_GIFTEM` (`give/disenoVista.ts`) y `VISTA_DESDE_GIFTEM` (`admin/CuponesPage.tsx`): las imágenes para compartir de regalos y cupones en inglés y portugués hechas antes se rehacen solas (desde «Mis regalos» y desde la página de cupones).
- La herramienta sin conexión no cambió: misma huella (`60a397ed…`).

## Pruebas

- `pnpm typecheck`, `pnpm test` (web, API y núcleo) y `pnpm e2e:simulado`: todo en verde.
- Tests nuevos: `apps/web/test/marca.test.ts` (nombre por idioma, ningún idioma nombra la marca de otro, geometría de los logotipos, manifiestos e imágenes, la entrada por giftembitcoin.com, imágenes a rehacer) y, en la API, mails y vista previa por idioma.
- Tablero de QA: las comprobaciones están redactadas más abajo y **entran al tablero cuando esto se publique** (hoy Matías no tendría qué probar: marcaría fallas que no son).

## Comprobaciones para el tablero de QA (agregar al publicar, en `extras/`)

| Id | Recorrido | Texto |
|---|---|---|
| `giftem-01` | r1 | Elegí EN en el selector de idioma: la cabecera y el pie dicen GIFT’EM BITCOIN, la pestaña del navegador dice «Gift’em Bitcoin» y el título del inicio es «This Christmas, gift’em bitcoin.» |
| `giftem-02` | r1 | Elegí PT en el selector de idioma: la cabecera y el pie dicen GIFT EM BITCOIN (tres palabras separadas) y la pestaña del navegador dice «Gift em Bitcoin» |
| `giftem-03` | r1 | Elegí ES y después IT en el selector de idioma: en los dos la cabecera sigue diciendo REGALALE BITCOIN |
| `giftem-04` | cruzadas | Escribí giftembitcoin.com en el navegador: abre la web en inglés (en portugués si tu navegador está en portugués); giftembitcoin.com/precios abre la página de precios en ese idioma |
| `giftem-05` | cruzadas | Pegá regalalebitcoin.com/en/ en un mensaje de WhatsApp sin enviarlo: la vista previa trae la imagen con GIFT’EM BITCOIN y giftembitcoin.com; con regalalebitcoin.com/pt/, GIFT EM BITCOIN |
| `giftem-06` | r9 | Armá un regalo eligiendo inglés como idioma de quien lo recibe y bajá la tarjeta para imprimir: al pie de la contratapa dice «Made with ₿ giftembitcoin.com»; con castellano dice regalalebitcoin.com |
| `giftem-07` | r2 | Mandá por WhatsApp el link de un regalo armado en inglés: la imagen de la vista previa trae el logotipo GIFT’EM BITCOIN |
| `giftem-08` | r8 | Con la web en inglés, pedí el link para entrar por mail: llega de «Gift'em Bitcoin», con el asunto «Your Gift’em Bitcoin access» y el logotipo GIFT’EM BITCOIN arriba |
| `giftem-09` | r13 | Abrí el link corto de un cupón agregándole ?l=en al final: el cupón muestra el logotipo de Gift’em Bitcoin al lado del código |
| `giftem-10` | r1 | Entrá a regalalebitcoin.com/mediakit y bajá al capítulo 11: están los logotipos de Gift’em Bitcoin y Gift em Bitcoin, y en Descargas se pueden bajar en SVG y PNG |
| `giftem-11` | cruzadas | Con la web en inglés en el celular, tocá «Add to my home screen» y seguí los pasos: el ícono queda con el nombre «Gift’em Bitcoin» |

`desde`: el día en que se publique. `origen`: «Marca por idioma (Gift’em Bitcoin y Gift em Bitcoin), publicado el …».

## ABIERTO (lo decide Rodolfo)

1. **El dominio en la barra.** Hoy giftembitcoin.com redirige y la barra muestra `regalalebitcoin.com/en/`. Que la web en inglés viva en giftembitcoin.com pide compartir las passkeys entre dominios («Related Origin Requests», analizado el 8/11 en `docs/analisis/2026-11-08-migracion-bitcoingifts.md`) y probarlo en los navegadores principales.
2. **Links y QR de los regalos en inglés y portugués:** siguen en `regalalebitcoin.com/r/…`, aunque la tarjeta diga giftembitcoin.com al pie. Pasarlos al dominio nuevo los haría depender de que ese dominio se renueve siempre.
3. **Mail de contacto:** sigue `hola@regalalebitcoin.com` en todos los idiomas. Un `hola@giftembitcoin.com` pide alias en Workspace y dominio en Resend.
4. **Política de privacidad y media kit:** siguen solo en castellano (decisión anterior). Traducir la política es un texto legal.
5. **Italiano:** sigue «Regalale Bitcoin».
6. **BitcoinGifts:** el 8/11 la decisión era migrar todo a BitcoinGifts. ¿Queda descartado?
