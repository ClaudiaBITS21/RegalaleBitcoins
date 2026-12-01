# Handoff 30/11/2026 (FINAL v4): sección "¿Qué hago con mis bitcoin?" y el link del regalo después de abrirlo

Estado: REEMPLAZADO por `docs/handoff/2026-12-01/que-hago-con-mis-bitcoins.md` (etapa 1 publicada en 42b2172). Decisión de la responsable del 30/11 sobre «Canjealos» (Bitrefill): texto
«Por tarjetas de regalo y recargas. Una opción es Bitrefill.» y aclaración «No cobramos nada por
nombrarla. La compra es entre vos y Bitrefill.»; se anota la excepción en `docs/contenido.md`; antes
de publicar se revisa qué ofrece Bitrefill desde AR, UY, GT y MX; la comisión de la red no se menciona.
Respuestas de la responsable (30/11) a lo ABIERTO: dirección `/r/<id>/que-hago`; textos propuestos de
«¡Listo!» («Ver qué más podés hacer» y «Guardá este link…»), sí; línea para pasar de un exchange a la
billetera propia con la guía suelta, sí; aclaración de CriptoYa, sí; la pregunta a quien regala va sola,
justo antes de pagar, con su texto: «Como llegaste por {Exchange}, tenés la oportunidad de
recomendarlo para cuando quieran vender. ¿Querés hacerlo?» (Sí / No); se pregunta aunque el exchange no
tenga el plus (sirve de estadística); no hay regalos anteriores con exchange; la línea de «dónde» del
panel, la propuesta; la vista previa de «Vendelos» la ven todos los exchanges, aclarando que necesita el
plus; no hace falta un link aparte para vender; la vidriera dice «Primero en “Vendelos”, donde quien
recibe un regalo armado desde tu link ve cómo vender sus bitcoin.»; franja «Este regalo lo
recuperaste.», sí; Bitrefill, solo texto.

Decidido por Rodolfo en el chat del 29 y 30/11/2026. **Reemplaza** a las versiones anteriores del mismo día (marcadas REEMPLAZADO). Lo marcado **ABIERTO** o **propuesta** se consulta con él antes de implementar. Maqueta de la sección (privada de Rodolfo): https://claude.ai/artifact/KK4HdppKbwQxpqVtvxS3p3

## 1. Qué es
- Una sección para quien recibe: **"¿Qué hago con mis bitcoin?"**. Hoy solo hay dos frases en «¡Listo!» (`listo.texto1`, `listo.texto2`; la segunda dice "pesos" fijo). Esta sección las reemplaza.
- El **link del regalo pasa a ser la casa del regalo**: después de abierto sigue sirviendo, y muestra cosas distintas según el momento y según quién lo abra.

Estructura de la sección:
1. **Atesoralos** — lo principal, destacado.
2. Subtítulo **"Si sentís que llegó el momento de gastarlos"**, con tres opciones más chicas: **Gastalos en tu zona**, **Canjealos**, **Vendelos**.

**Patrón de las tres opciones (decidido por Rodolfo):** texto corto → botón → aclaración chica debajo del botón. Las tres iguales.

## 2. Textos de la sección (es-AR)

Título: **¿Qué hago con mis bitcoin?**

### Atesoralos
Etiqueta: "Lo que te recomendamos"

> Bitcoin es un buen tesoro porque:
> - **Es escaso:** nunca va a haber más de 21 millones.
> - **Es buen dinero:** se divide, se manda a cualquier parte del mundo y no se puede falsificar.
> - **Es solo tuyo:** mientras esté en tu billetera, nadie te lo puede congelar ni quitar.
> - **No vence:** pueden pasar años y van a seguir ahí, intactos.
>
> En síntesis, es quizás el único dinero realmente escaso, tuyo y que no depende de ningún gobierno ni empresa. Por eso tanta gente lo elige para guardar a largo plazo: un gran tesoro para dejarles a los tuyos o para gastar más adelante.

- Decidido que **no** van acá: la línea de que el precio sube y baja, las 12 palabras, y un punto aparte sobre heredarlos.
- Regla vigente: cero promesas de precio en los textos de la web. No agregar "tiende a apreciarse" ni parecidos.
- **Propuesta de Claude, ABIERTO:** una línea chica al pie, para quien abrió el regalo hacia un exchange: "¿Los mandaste a un exchange? Pasalos a tu propia billetera →", que lleve a la guía de BlueWallet. Requiere que la guía (`guia.*`) pueda abrirse suelta, fuera del flujo de abrir un regalo y con otro final. No se repite la guía dentro de la sección.

### Gastalos en tu zona
Texto:
> Hay comercios que aceptan bitcoin. Buscalos en BTC Map, un mapa abierto y gratuito.

Botón: "Ver el mapa" → `https://btcmap.org/`

Aclaración, debajo del botón:
> El mapa puede estar desactualizado.

Link simple en pestaña nueva; no incrustar el mapa.

### Canjealos
Texto:
> Por tarjetas de regalo y recargas. Te recomendamos probar Bitrefill.

Botón: "Ir a Bitrefill" → `https://www.bitrefill.com/`

Aclaración, debajo del botón:
> No cobramos nada por recomendarla. Las compras son entre vos y Bitrefill.

- **Sin "Cómo hacerlo"** (decisión de Rodolfo, 30/11): cómo se usa lo aprende en Bitrefill. No se explica ni se promueve el camino de cargar saldo sin billetera, y **no** va ningún link a esto desde el paso «¿Tenés una billetera de Bitcoin?».
- Sin código de afiliado ni de referido. Bitrefill ofreció activar comisiones cuando Rodolfo quiera; si algún día se activan, la aclaración se cambia **antes**.
- Link a la portada, que detecta el país. No usar `/auto` ni rutas por país: Bitrefill no garantiza mantenerlas.
- Solo texto, sin logo. Hay permiso y logos guardados en Drive ("RegalaleBitcoin - logos de terceros"). **ABIERTO:** si se usa, va servido desde nuestro origen.
- Sin scripts ni widgets de terceros. No se integra su API. Para la web, cualquier dirección que pegue quien recibe es una dirección más (regla 3 de `docs/operacion.md`).

### Vendelos
Texto:
> Podés hacerlo entre pares (P2P) o en un exchange de tu confianza.

P2P se nombra como forma, sin recomendar ninguna plataforma (decisión del 21/10).

**Salida sin recomendación de nadie: CriptoYa** (decidido por Rodolfo, 30/11).
Botón: "Ver precios en CriptoYa" (el texto ya existe: `regalar.sinBtc.compararLink`).
Aclaración, debajo del botón (redacción de Claude, **ABIERTO**):
> CriptoYa compara precios entre plataformas. Vendés en la que elijas.

- Usar lo mismo que la parte de comprar: `browserCriptoyaUrl` (`pais.ts`), que lleva a la versión del país y **no muestra el botón** donde CriptoYa no tiene versión.

**Dos casos:**
- **Sin exchange:** texto, botón de CriptoYa y aclaración.
- **Con exchange (punto 4):** texto, **primero** el bloque del exchange y **debajo** CriptoYa con su aclaración, completo y visible (decisión del 29/11: las otras formas de vender quedan debajo). En este caso el botón de CriptoYa va en estilo más liviano (contorno), para no competir con el del exchange.

## 3. En qué momento aparece cada cosa

Recorrido de quien recibe: abre el link → 4 palabras → «¿Tenés una billetera?» (guía si no) → pega la dirección → «¡Listo!» → tiempo después.
La billetera va antes e independiente, como hoy. Esta sección es de «¡Listo!» en adelante.

- **«¡Listo!»:** solo "Atesoralos" en corto y un acceso a la sección completa (propuesta de texto: "Ver qué más podés hacer"). No la sección entera: esa pantalla ya tiene la confirmación, el agradecimiento y el botón de regalar.
- **También en «¡Listo!»**, una línea para que guarde el link (propuesta de texto): "Guardá este link: es la tarjeta de tu regalo, y acá vas a encontrar qué hacer con tus bitcoin."
- **El link del regalo ya abierto** (hoy muestra la tarjeta, el mensaje, el bloque «equivale», el aviso y la transacción): suma "Atesoralos" en corto y el acceso a la sección. La tarjeta, el mensaje y quién lo regaló quedan ahí para siempre: es la idea de la medallita.
- **La sección completa:** página propia. También enlazada desde el panel de quien recibe.
- **Condición:** todo esto se muestra solo si el regalo lo abrió **quien lo recibía** (`reclamo`). Si lo recuperó quien lo regaló (`recupero`), no aparece nada de la sección.
- **ABIERTO:** redacción final de los dos textos propuestos y dirección de la página.

## 4. Bloque del exchange en "Vendelos" (plus pago)
Es la parte visible de "Primero en «Quiero vender»" del handoff `2026-11-29/exchanges-link-de-invitacion.md`, y **cierra el ABIERTO de la leyenda** de aquel.

Se muestra solo si: (1) el regalo trae el código de un exchange en la tarjeta cifrada (`ex` en `packages/core/src/card.ts`); (2) ese exchange tiene el plus activo; (3) quien recibe está en un país donde opera. Si no, "Vendelos" queda sin el bloque.

**Tiene que verse como los otros dos lugares donde ya aparece el exchange** (la franja y el bloque de «¿No tenés bitcoin?»): mismo logo (`exchange-logo`), mismo nombre y la **misma descripción** de `exchange.franja`: "una plataforma para comprar y vender bitcoin".

Texto, según lo que eligió quien regala:
- **Eligió Sí:** "**{De} te recomienda {Exchange},** una plataforma para comprar y vender bitcoin. Podés probarla vos también." Sin nombre: "**Quien te regaló te recomienda {Exchange},** …".
- **Eligió No:** "**Este regalo se armó desde un link de {Exchange},** una plataforma para comprar y vender bitcoin."

Botón: "Ir a {Exchange}" (el link que el exchange ya cargó).

**Aclaración debajo del botón (decidido por Rodolfo, 30/11):**
- Con **Sí**: "**La recomendación es real y de {De}.**" Sin nombre de quien regala: "La recomendación es real y de quien te regaló." (`{De}` es el nombre que escribió quien regala; en la maqueta figura "Rodolfo" solo como ejemplo.)
- Con **No**: sin aclaración.
- **No** va la etiqueta "Espacio patrocinado", ni la línea "{Exchange} paga por este espacio": sobre "te recomienda", hacen que una recomendación verdadera parezca publicidad engañosa.
- Si corresponde algún aviso de espacio pago frente a quien recibe, se define en la consulta con el abogado que ya está anotada como pendiente en el handoff de exchanges del 29/11. No agregarlo por cuenta propia.

Criterio: "recomendamos", en voz de la web, queda solo para lo que no es pago (Bitrefill). En el espacio pago recomienda quien regala, y solo si lo eligió. Nunca afirmar que quien regaló "usa" o "confía en" el exchange.

El plus también alcanza a **quien entró por el link del exchange** y mira la sección sin haber recibido un regalo: ahí va el texto que ya existe, "Te invita {Exchange}, una plataforma para comprar y vender bitcoin." (`exchange.franja`), con el mismo botón.

## 5. Pregunta a quien regala
Solo le aparece a quien llegó por el link de un exchange (origen `ex:<slug>`, exchange activo).

> **¿Querés recomendarle {Exchange} a quien recibe?**
> ◯ **Sí:** vos recomendás {Exchange}.
> ◯ **No:** solo se nombra a {Exchange}.

- **Obligatoria, sin opción elegida por defecto.** No se sigue sin elegir.
- La respuesta viaja en la tarjeta cifrada, junto a `ex`. El servidor no la conoce.
- Regalos ya armados con `ex` y sin respuesta: se tratan como "No" (propuesta).
- **ABIERTO:** en qué paso va. Propuesta: al final del paso de nombre y mensaje.
- **ABIERTO:** si se pregunta aunque el exchange no tenga el plus. Propuesta: sí, igual que el código, para que valga al activarlo.

## 6. Panel del exchange (área de empresas): que la vista previa coincida con la web
Pedido de Rodolfo (30/11), reiterado: este handoff incluye lo que hay que cambiar en el área de empresas para que lo que el exchange ve en «Así se va a ver» corresponda con lo que la web muestra.

**Verificado el 30/11 (commit 51e6896):** la vista previa de `exchangeCuenta.tsx` muestra la franja y el bloque de «¿No tenés bitcoin?» con las mismas clases y textos que `ui.tsx` y `give/SinBitcoin.tsx`. Coincide.

**A sumar:**
- **Tercera vista previa: el bloque de "Vendelos"**, con el mismo componente que use la sección real (nunca una copia). Las **dos variantes** (Sí / No), con un nombre de ejemplo y, en la del Sí, la aclaración de abajo.
- **Su propia línea de "dónde"**: lo ve quien recibe, no quien entra por el link, así que `ex.cuenta.vistaAyuda` no vale para este bloque. **ABIERTO:** redacción.
- **Mostrarle la pregunta** que ve quien regala, para que entienda de dónde sale cada variante.
- **Renombrar en la vidriera** (`ex.vidriera.vender`): la sección se llama «Vendelos», no «Quiero vender». **ABIERTO:** redacción.
- **ABIERTO:** si esta vista previa la ven todos los exchanges o solo los que tienen el plus. Propuesta: todos, porque es lo que vende el plus.
- **ABIERTO:** el exchange carga un solo link ("web o link de compra"); definir si hace falta uno aparte para vender.
- Regla para adelante: cualquier lugar nuevo donde aparezca la marca de un exchange suma su vista previa en el panel, con el componente real.

## 7. Franja para quien regaló, en el mismo link
Idea de Rodolfo: que el link también le sirva a quien regaló.

- **Cómo se reconoce:** por la sesión, no por el link (que lo tienen los dos). Si el navegador tiene la cuenta abierta y el regalo está entre los suyos, es quien lo hizo. La comprobación la hace **el navegador**, no el servidor, para que siga funcionando con la data cifrada por la passkey. Hoy la página del regalo no distingue.
- **Regalo sin abrir** (la parte que más le interesa a Rodolfo):
  > **Este regalo lo hiciste vos. Todavía no lo abrieron.**
  > Volver a mandarlo · Verlo en mi panel

  "Volver a mandarlo" abre el paso de compartir que ya existe (WhatsApp, mail, copiar, tarjeta). "Verlo en mi panel" lleva a ese regalo en el panel.
- **Regalo abierto por quien recibía:** "**Este regalo lo hiciste vos. Ya lo abrieron.**" con "Verlo en mi panel" y "Regalar de nuevo".
- **Regalo recuperado por él:** propuesta: "**Este regalo lo recuperaste.**" con "Verlo en mi panel".
- Con la franja, quien regaló **no** ve lo que es del otro: ni el mensaje de agradecimiento ni la sección.
- **La franja no da poderes.** Recuperar o editar sigue siendo desde el panel, con su passkey.
- **Sin sesión** (otro dispositivo), ve la página como cualquiera, igual que hoy. No es problema: con el regalo abierto, ver la sección le confirma que lo retiraron.
- Sin cambios: la cancelación sigue sin avisarle a quien recibe.

## 8. Orden sugerido
1. Página de la sección con sus textos, y su integración en «¡Listo!» y en el link del regalo abierto.
2. Franja para quien regaló.
3. Pregunta a quien regala (para que los regalos ya lleven la respuesta), bloque del exchange y tercera vista previa del panel.

## Diseño e idiomas
Ver la maqueta: Atesoralos como bloque grande; las tres opciones como tarjetas más chicas, cada una con un ícono de trazo propio y el patrón texto → botón → aclaración. Mobile first, línea Confeti. Todos los idiomas de la web, incluida la variante de español con tú.

## Descartado
- En la sección: aviso de que el precio sube y baja, y las 12 palabras.
- En Bitrefill: el plegado "Cómo hacerlo", el camino sin billetera y el link desde el paso de la billetera.
- En el exchange: la etiqueta "Espacio patrocinado", la línea "{Exchange} paga por este espacio", y cualquier leyenda que afirme que quien regaló usa o confía en el exchange.
- En BTC Map: aviso sobre Lightning o recomendar una segunda billetera.
- Mandar a quien regaló directo al panel al abrir el link.
