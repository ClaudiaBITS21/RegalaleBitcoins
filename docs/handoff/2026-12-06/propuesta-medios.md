# Encargo para Claude Code: página de propuesta para medios en regalalebitcoin.com

Estado: INTEGRADO (PR «Propuesta para medios»). Dirección: https://regalalebitcoin.com/medios/CODIGO

Para una sesión de Claude Code abierta en el repositorio de regalalebitcoin.com. Lo escribió Claude desde el proyecto In House el 6 de diciembre de 2026, a pedido de Rodolfo.

## Qué queremos

Pasar a la web la página de propuesta que Rodolfo le manda a podcasts, canales y medios, tal como quedó aprobada. Hoy vive como artefacto de Claude: https://claude.ai/artifact/FiuLW2Gc5EcFCttAyzF7KL

Rodolfo aprobó textos y orden. No reescribas ni reordenes el contenido. Lo visual sí se rehace con la identidad y los componentes del sitio (ver «Identidad de marca»).

## Material

En esta misma carpeta:

- `propuesta-medios-pagina.html`: la página completa (estilos, estructura y script). Sirve como referencia de contenido, orden y comportamiento.
- `propuesta-medios-textos.json`: todos los textos en español (vos) e inglés, por clave. Es la versión aprobada el 6/12/2026.

## Identidad de marca

El artefacto imita la marca desde afuera. En la web tiene que ser la marca real:

- Seguí el manual de identidad del sitio (`/mediakit`) y usá las piezas que ya existen (`marca.svg`, `ui.tsx`, `styles.css`): encabezado, pie, botones, tipografías y colores del sitio. No copies los estilos del artefacto si el sitio ya tiene el componente.
- Logotipo e isotipo: los del sitio, respetando versiones según fondo, espacio libre y tamaños mínimos del manual. No uses el SVG redibujado del artefacto.
- Color: naranja y tinta son la marca; amarillo, rosa y celeste solo como acentos de fiesta. Nunca texto blanco o naranja donde el manual lo prohíbe por contraste.
- Tipografía: Bricolage Grotesque para títulos y DM Sans para texto, autoalojadas como en el resto del sitio.
- El nombre en un texto: «Regalale Bitcoin», con el color que indica el manual según el fondo; el dominio en minúscula y junto.
- Cupón: el componente real de cupón, con el logo del medio al lado del de Regalale Bitcoin, sin reemplazarlo.
- Voz: rioplatense con vos, cercana y sin jerga. Se dice «abrir» un Regalo, no «reclamar». No se promete precio ni rendimiento.
- Modo claro y oscuro, y vista en teléfono, como el resto del sitio.

Si algún texto aprobado choca con el manual, no lo cambies por tu cuenta: avisale a Rodolfo.

## Cómo integrarla

1. **Ruta.** Una página pública, por ejemplo `/propuesta/<CODIGO>`, donde el código es el cupón del medio (4 a 20 letras y números). Sin código, muestra un código de ejemplo. Proponele la ruta a Rodolfo antes de fijarla.
2. **Sin indexar.** `noindex`, fuera del sitemap y del menú. Es una página para mandar por link.
3. **Sin recursos de terceros.** Ningún script, tipografía ni imagen externa.
4. **Datos reales del cupón.** Si el código existe, tomá de ahí el tope de personas, la vigencia y lo que da, en vez de los textos fijos («50 cupos», «6 de enero de 2027»). Si no existe todavía, mostrá los valores de la oferta estándar.
5. **Idiomas.** Hay textos en español con vos y en inglés. Integralos al sistema de idiomas del sitio. Para tú, portugués e italiano no hay traducción aprobada: preguntale a Rodolfo si las quiere antes de generarlas.
6. **Links internos.** Hoy apuntan a las páginas en español: `/comparativa`, `/por-que`, `/por-que#historia`, `/sin-custodia`, `/privacidad`. Que sigan el idioma de la página.
7. **Sacar la edición en pantalla.** El botón «Editar textos» y todo lo que usa `window.claude` es propio del artefacto. En la web los textos viven donde viven los demás.
8. **Medición.** Abrir esta página no debe contar como uso del cupón ni fijar el origen de la visita: quien la abre es el medio, no su audiencia. El link que cuenta sigue siendo `/c/<CODIGO>`.
9. **Función «Probar con mi logo».** Es una vista previa local: la imagen no se sube. Mantenela así.

## Reglas de texto

- Regalo(s) y Lista(s) con mayúscula cuando nombran el objeto del producto; cantidades en número («10 Regalos y 1 Lista»).
- «Packs», no «planes».
- No se mencionan comisiones ni pagos por resultado.
- Firma y presentación: «Rodo», sin apellido, en la sección «Invitame a tu programa».

## Entregables

1. La página funcionando en la ruta acordada, en español e inglés, con la identidad del sitio.
2. La dirección final, para que In House la cargue en «Link de la página de propuesta» del panel y los mensajes a medios la usen.
3. Lista de lo que quedó distinto al artefacto y por qué, incluidos los textos que chocaron con el manual de marca.

## Decisiones de la responsable (6/12/2026)

- Ruta: `/medios/CODIGO` (no `/propuesta/`).
- Castellano con tú, portugués e italiano: traducidos por Code y publicados sin revisión previa.
- «Qué hace» en castellano: va tal cual (estaba completo; la consulta salió de un error de lectura).
- «No KYC. No Travel Rule.»: se deja. **Reemplazado el 7/12** (`docs/handoff/2026-12-07/aviso-exchange-convenio-medios.md`): ahora dice «No pedimos documentos porque no custodiamos nada.»; «Qué te pido» cambia el punto 3 y suma el 4 (no prometer precio ni rendimiento).

## Lo que quedó distinto al artefacto, y por qué

- **Forma:** cabecera, pie, hero naranja, listas con tilde, botones, tipografías y colores del sitio
  (como `/empresas`). El logotipo es el del sitio. Sin confeti dibujado a mano ni SVG redibujado.
- **Cupón:** el ticket real del sitio (`cuponTicket.tsx`, el mismo de `/c/…`), con el logo del medio
  del otro lado de la línea. Sin logo cargado, el espacio dice «Tu logo».
- **Idioma:** el selector del sitio (ES vos/tú, PT, EN, IT) en lugar de los botones ES/EN.
- **Datos del cupón:** si el código existe (`GET /api/medios/CODIGO`, solo lectura), lo que da, para
  cuántas cuentas y hasta cuándo salen del cupón; si no, la oferta estándar (1 Lista, 50 cuentas,
  hasta el 6/1/2027). Los textos con esos datos llevan variables: «Con tu código, cada persona recibe
  {que} sin costo…», «{que} gratis», «Válido hasta el {fecha}», «Hay {n} cupos… hasta el {fecha}».
  En inglés, «1 free List» pasó a «{que} for free» / «{que}, free» por el orden de las palabras.
- **El link:** el que cuenta es el link corto del cupón, `regalalebitcoin.com/c/XXXXX` (5 letras al
  azar que genera el admin, no el código del medio: `/c/` no acepta códigos largos). Mientras el
  cupón no exista, la página muestra `regalalebitcoin.com/invitacion/CODIGO`, que funciona en cuanto
  se crea el cupón con ese código.
- **Edición en pantalla:** se sacó («Editar textos», `window.claude`); los textos están en
  `apps/web/src/i18n/*.ts` con el prefijo `medios.`.
- **Medición:** abrir `/medios/…` no cuenta como visita ni fija el origen. noindex, fuera del
  sitemap y del menú.
- **Links internos:** van en el idioma de la página y en la misma pestaña.
- **Etiqueta «Así se ve en la descripción…»:** en gris oscuro, no en amarillo (contraste).
- **Castellano con tú:** la marca va «Regálale Bitcoin», como en el resto del sitio con tú.

## Textos que conviene que mire Rodolfo (no se cambiaron)

- «Qué hace» dice «claves para recuperarlos»: en el sitio «recuperar» es lo que hace quien regala
  (aj-015); quien recibe «abre». Las traducciones dicen «para abrirlo».
- «Sirve tanto para Regalar…»: «Regalar» con mayúscula siendo verbo; «a que regalo físico» sin tilde
  («a qué»).
- El cierre firma «Rodolfo»; la presentación dice «Rodo».
