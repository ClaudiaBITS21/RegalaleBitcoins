# Handoff 21/12/2026: vista previa de giftembitcoin.com (sitio propio, misma web)

Estado: INTEGRADO (rama `claude/project-thread-h1d125`). Sitio `giftembitcoin` creado por Rodolfo el 21/12/2026; destino `giftem`. ABIERTOS respondidos por Rodolfo el 21/12/2026: (1) «ok», el link pelado queda en inglés también para Brasil (para portugués, giftembitcoin.com/pt); (2) una sola huella, la de regalalebitcoin.com, con la línea en /sin-custodia (`custodia.verificar.giftem`).

Pedido de Rodolfo, 21/12/2026. Base: `main` 2528c45.

## El problema

Al pegar `https://giftembitcoin.com` en WhatsApp, la vista previa dice «Regalale Bitcoin: Regalar
bitcoin sin custodia» con `og-navidad.jpg` (en castellano), bajo el dominio giftembitcoin.com.

Causa: `giftembitcoin.com` es un dominio personalizado del mismo sitio de Firebase
(`regalalebitcoins`), así que `/` sirve `index.html` en castellano. El paso a inglés o portugués lo
hace `entradaGiftem` (`apps/web/src/marca.ts`) al cargar, y los que arman vistas previas (WhatsApp,
X, Telegram, iMessage, Slack) no ejecutan JavaScript.

Comprobado el 21/12 contra producción:

| Dirección | og:title | og:image |
| --- | --- | --- |
| `giftembitcoin.com/` | Regalale Bitcoin: Regalar bitcoin sin custodia | `og-navidad.jpg` |
| `giftembitcoin.com/en` | Gift'em Bitcoin: Give bitcoin without custody | `og-navidad-en.jpg` |

Lo mismo pasa con cualquier página pública sin prefijo de idioma (`giftembitcoin.com/precios`, etc.).

## Decisiones de Rodolfo (21/12/2026)

1. **giftembitcoin.com pasa a un sitio de Firebase propio que sirve la misma web**, con las páginas
   públicas sin prefijo en inglés. No es una redirección desde el servidor (se mantiene lo decidido
   el 17/12, y así no se pierde la entrada en portugués, que depende del idioma del navegador).
2. **Castellano sigue siendo Regalale Bitcoin.** Quien elige castellano (o italiano) ve la marca y
   el dominio de siempre. No cambia nada de `marcaDe` ni de `entradaGiftem`.
3. **Las dos webs se actualizan siempre juntas.** No puede existir una versión publicada en una y
   no en la otra. Es condición del diseño, no una buena práctica: ver «Una sola publicación».

## Qué hacer

### 1. Segundo destino de hosting, armado a partir de la misma compilación

- Nuevo sitio en el proyecto `regalalebitcoins` (nombre sugerido: `giftembitcoin`) y destino
  `giftem` en `.firebaserc`.
- `build:mainnet` sigue compilando **una sola vez** a `dist-mainnet`. Un paso nuevo al final
  (sugerido: `scripts/giftem.mjs`) arma `dist-giftem`:
  - copia entera de `dist-mainnet` (mismos archivos de JS y CSS, mismas huellas en los nombres);
  - cada página pública en castellano se reemplaza por su versión en inglés: `en/index.html` →
    `index.html`, `en/precios.html` → `precios.html`, y así con todas las de `PUBLIC_PAGES`
    (también `listas/nueva.html`). Sin lista escrita a mano: recorrer las mismas páginas que
    recorre `prerender.mjs`.
  - Nada más cambia. `canonical`, `og:url` y `hreflang` quedan apuntando a `regalalebitcoin.com/en/…`
    (un solo canónico para buscadores; WhatsApp muestra el dominio del link pegado, no el de `og:url`).
- El script falla si alguna página pública no tiene versión en inglés, o si el `index.html` que
  deja no tiene `og:site_name` «Gift’em Bitcoin» y una imagen `og…-en.jpg`.
- No se compila dos veces ni se agrega una variable de entorno de marca: una segunda compilación
  es justo lo que permitiría que las dos webs diverjan.

### 2. `firebase.json` sin duplicar a mano

El destino `giftem` necesita los mismos `redirects`, `rewrites` (API, `/r/**`, `/c/**`, páginas) y
`headers` (CSP incluida) que `mainnet`; solo cambia `public`. Son ~300 líneas: copiadas a mano se
van a desincronizar. Elegir una:

- generar `firebase.json` desde un script con una sola definición compartida, o
- dejar las dos entradas escritas y agregar un test que falle si difieren en algo que no sea
  `target` y `public`.

### 3. Una sola publicación

- En `.github/workflows/deploy.yml`, el paso de Firebase publica los dos destinos en el mismo
  comando: `deploy --only hosting:mainnet,hosting:giftem`. No hay workflow ni botón para publicar
  uno solo.
- Después de publicar, un paso de comprobación que haga fallar el workflow si no coinciden: pedir
  `version.json` a `regalalebitcoin.com` y a `giftembitcoin.com` y comparar el commit. Si Firebase
  publica uno y falla en el otro, tiene que quedar en rojo y a la vista.
- `docs/deploy.md`: reemplazar la «mejora posible, sin urgencia» por esta configuración, y agregar
  a la lista de después de publicar: «las dos webs muestran el mismo commit».
- Signet: no hace falta un segundo sitio.

### 4. Tests

- `scripts/giftem.mjs`: con una carpeta de prueba, el `index.html` resultante es el de inglés y el
  resto de los archivos es idéntico byte a byte.
- Regla de las dos webs: el test de `firebase.json` del punto 2.
- `entradaGiftem` no cambia; sus tests tampoco.

## Pasos manuales (Rodolfo, en la consola de Firebase)

En este orden, para que el dominio no quede sin sitio:

1. Crear el sitio nuevo de Hosting en el proyecto `regalalebitcoins`.
2. Dar a `deploy-hosting@regalalebitcoins.iam.gserviceaccount.com` permiso sobre el sitio nuevo (si
   el rol es por proyecto, ya lo tiene).
3. Publicar una vez con el workflow, con los dos destinos.
4. Recién ahí: quitar `giftembitcoin.com` y `www.giftembitcoin.com` del sitio `regalalebitcoins` y
   agregarlos al nuevo. Los registros DNS no cambian (misma IP de Firebase); puede pedir de nuevo el
   TXT de verificación y tardar en emitir el certificado.

## Cómo probar

- `curl -s https://giftembitcoin.com/ | grep -E 'og:(title|image|site_name)'` → Gift’em Bitcoin y
  `og-…-en.jpg`. Lo mismo con `/precios`.
- `curl -s https://regalalebitcoin.com/ | grep og:title` → Regalale Bitcoin, sin cambios.
- En un navegador en inglés, `giftembitcoin.com` lleva a `regalalebitcoin.com/en/`; en portugués, a
  `/pt/`; un link `giftembitcoin.com/r/…#…` abre el regalo con el `#` intacto.
- En `regalalebitcoin.com/en/`, elegir ES en el selector: marca Regalale Bitcoin.
- WhatsApp guarda la vista previa por link: para verla nueva, pegar `https://giftembitcoin.com/?v=2`.

## ABIERTO (consultar con Rodolfo)

- **Portugués en la vista previa.** El link pelado va a mostrar siempre la marca en inglés
  («Gift’em»), aunque quien lo reciba esté en Brasil: quien arma la vista previa no informa idioma.
  Para difundir en portugués, usar `giftembitcoin.com/pt`. ¿Alcanza, o hace falta otra cosa?
- **Huella del sitio.** `version.json` y `/sin-custodia` describen la huella de `dist-mainnet`. El
  sitio de giftem difiere solo en los HTML de las páginas públicas sin prefijo. Propuesta: una sola
  huella (la de mainnet), y una línea en `/sin-custodia` que diga que giftembitcoin.com es la puerta
  de entrada y que la verificación se hace sobre regalalebitcoin.com.

## Tablero de QA

Al publicarse, agregar comprobaciones en `cruzadas`: vista previa de `giftembitcoin.com` en
WhatsApp (marca e imagen en inglés) y «las dos webs muestran la misma versión».
