# Handoff 1/12/2026 (PARA INTEGRAR): sección "¿Qué hago con mis bitcoins?" y el link del regalo después de abrirlo

Estado: INTEGRADO (etapas 1 y 2 en 1d7dcfe y 9e74a85; etapa 3 en el PR de la pregunta, el bloque de «Vendelos» y la vista previa del panel). bitcoin.org: sin publicar (punto 8: no tiene secciones para España, Italia ni EE.UU., revisado el 1/12).

Respuestas de la responsable a los ABIERTOS del punto 11 (1/12/2026):
- Dirección de la página: `/r/<id>/que-hago`, como está publicada.
- La pregunta del punto 5 va al momento de pagar (antes de pagar).
- Se pregunta a todos, tenga o no el plus el exchange.
- Regalos ya armados con `ex` y sin respuesta: no se tratan como «No» (no hay regalos previos con `ex`).
- Panel del exchange: las redacciones propuestas en el punto 6 (línea de «dónde» y renglón de la vidriera).
- No hace falta un link aparte para vender.
- Bitrefill: solo texto, sin logo.
- «Panel de quien recibe» (punto 3): no existe; no se enlaza.
- Revisión del catálogo de Bitrefill por país: no hace falta.

Versión única. Decidido por Rodolfo en los chats del 29/11, 30/11 y 1/12/2026. **Reemplaza** a todas las versiones y complementos anteriores de esta sección (marcados REEMPLAZADO). Lo que no dice ABIERTO está decidido. Los ABIERTOS están juntos en el punto 11 y ninguno frena el punto 1 del orden.

Maqueta de la sección (privada de Rodolfo): https://claude.ai/artifact/KK4HdppKbwQxpqVtvxS3p3

## 1. Qué es
- Una sección para quien recibe: **"¿Qué hago con mis bitcoins?"**. Hoy solo hay dos frases en «¡Listo!» (`listo.texto1`, `listo.texto2`; la segunda dice "pesos" fijo). Esta sección las reemplaza.
- El **link del regalo pasa a ser la casa del regalo**: después de abierto sigue sirviendo, y muestra cosas distintas según el momento y según quién lo abra.

Estructura de la sección:
1. **Atesoralos** — lo principal, destacado.
2. Subtítulo **"Si sentís que llegó el momento de gastarlos"**, con tres opciones más chicas: **Gastalos en tu zona**, **Canjealos**, **Vendelos**.

**Patrón de las tres opciones:** texto corto → botón → aclaración chica debajo del botón. Las tres iguales.

## 2. Textos (es-AR, con vos)

Título: **¿Qué hago con mis bitcoins?**

"Bitcoins" va en plural cuando se habla de los de alguien ("mis bitcoins", "tus bitcoins"), como ya hace la web. Queda en singular cuando es genérico ("aceptan bitcoin", "comprar y vender bitcoin"). No usar "bitcoines".

### Atesoralos
Etiqueta: "Lo que te recomendamos"

> Bitcoin es un buen tesoro porque:
> - **Es escaso:** nunca va a haber más de 21 millones.
> - **Es buen dinero:** se divide, se manda a cualquier parte del mundo y no se puede falsificar.
> - **Es solo tuyo:** mientras esté en tu billetera, nadie te lo puede congelar ni quitar.
> - **No vence:** pueden pasar años y van a seguir ahí, intactos.
>
> En síntesis, es quizás el único dinero realmente escaso, tuyo y que no depende de ningún gobierno ni empresa. Por eso tanta gente lo elige para guardar a largo plazo: un gran tesoro para dejarles a los tuyos o para gastar más adelante.

Línea chica al pie, para quien abrió el regalo hacia un exchange:
> ¿Los mandaste a un exchange? Pasalos a tu propia billetera →

- Lleva a la guía de BlueWallet. Para eso **la guía (`guia.*`) tiene que poder abrirse suelta**, fuera del flujo de abrir un regalo y con otro final. No se repite la guía dentro de la sección.
- **No** van acá: la línea de que el precio sube y baja, las 12 palabras, ni un punto aparte sobre heredarlos.
- Regla vigente: cero promesas de precio en los textos de la web. No agregar "tiende a apreciarse" ni parecidos.

### Si sentís que llegó el momento de gastarlos

**Gastalos en tu zona**
- Texto: "Hay comercios que aceptan bitcoin. Buscalos en BTC Map, un mapa abierto y gratuito."
- Botón: "Ver el mapa" → `https://btcmap.org/`
- Aclaración: "El mapa puede estar desactualizado."

**Canjealos**
- Texto: "Por tarjetas de regalo y recargas. Te recomendamos probar Bitrefill."
- Botón: "Ir a Bitrefill" → `https://www.bitrefill.com/`
- Aclaración: "No cobramos nada por recomendarla. Las compras son entre vos y Bitrefill."

**Vendelos**
- Texto: "Podés hacerlo entre pares (P2P) o en un exchange de tu confianza."
- Botón y aclaración, según el país (nunca los dos):
  - **Donde CriptoYa tiene versión** (AR, BO, BR, CL, CO, MX, PE, VE; usar `browserCriptoyaUrl` de `pais.ts`): botón "Ver precios en CriptoYa" (`regalar.sinBtc.compararLink`) · aclaración "CriptoYa compara precios entre plataformas. Vendés en la que elijas."
  - **En el resto** (cuando `browserCriptoyaUrl` da `null`): botón "Ver exchanges de tu país" → directorio de bitcoin.org · aclaración "Es una lista de bitcoin.org. No compara precios."
- Cuando corresponde, **antes** del botón va el bloque del exchange (punto 4). En ese caso el botón de CriptoYa o bitcoin.org va debajo, en estilo más liviano (contorno).
- P2P se nombra como forma, sin recomendar ninguna plataforma (decisión del 21/10).

### En «¡Listo!»
- "Atesoralos" en corto, y un acceso a la sección: "Ver qué más podés hacer".
- "Guardá este link: es la tarjeta de tu regalo, y acá vas a encontrar qué hacer con tus bitcoins."

## 3. En qué momento aparece cada cosa
Recorrido de quien recibe: abre el link → 4 palabras → «¿Tenés una billetera?» (guía si no) → pega la dirección → «¡Listo!» → tiempo después. La billetera va antes e independiente, como hoy. Esta sección es de «¡Listo!» en adelante.

- **«¡Listo!»:** lo del punto anterior. No la sección entera: esa pantalla ya tiene la confirmación, el agradecimiento y el botón de regalar.
- **El link del regalo ya abierto** (hoy muestra la tarjeta, el mensaje, el bloque «equivale», el aviso y la transacción): suma "Atesoralos" en corto y el acceso a la sección. La tarjeta, el mensaje y quién lo regaló quedan ahí para siempre.
- **La sección completa:** página propia. También enlazada desde el panel de quien recibe.
- **Condición:** todo esto se muestra solo si el regalo lo abrió **quien lo recibía** (`reclamo`). Si lo recuperó quien lo regaló (`recupero`), no aparece nada de la sección.
- No va ningún link a esta sección desde el paso «¿Tenés una billetera de Bitcoin?».

## 4. Bloque del exchange en "Vendelos" (plus pago)
**Cambiado el 7/12/2026** (`docs/handoff/2026-12-07/aviso-exchange-convenio-medios.md`): debajo del botón va siempre «{Exchange} apoya a Regalale Bitcoin.» (sin «patrocinado»).

Es la parte visible de "Primero en «Quiero vender»" del handoff `2026-11-29/exchanges-link-de-invitacion.md`, y **cierra el ABIERTO de la leyenda** de aquel.

Se muestra solo si: (1) el regalo trae el código de un exchange en la tarjeta cifrada (`ex` en `packages/core/src/card.ts`); (2) ese exchange tiene el plus activo; (3) quien recibe está en un país donde opera. Si no, "Vendelos" queda sin el bloque.

**Tiene que verse como los otros dos lugares donde ya aparece el exchange** (la franja y el bloque de «¿No tenés bitcoin?»): mismo logo (`exchange-logo`), mismo nombre y la **misma descripción** de `exchange.franja`: "una plataforma para comprar y vender bitcoin".

Según lo que eligió quien regala (punto 5):
- **Sí:** "**{De} te recomienda {Exchange},** una plataforma para comprar y vender bitcoin. Podés probarla vos también." · botón "Ir a {Exchange}" · aclaración "La recomendación es real y de {De}."
  - Sin nombre de quien regala: "**Quien te regaló te recomienda {Exchange},** …" y "La recomendación es real y de quien te regaló."
- **No:** "**Este regalo se armó desde un link de {Exchange},** una plataforma para comprar y vender bitcoin." · botón "Ir a {Exchange}" · sin aclaración.

`{De}` es el nombre que escribió quien regala. El botón usa el link que el exchange ya cargó.

- **No** va etiqueta "Espacio patrocinado" ni la línea "{Exchange} paga por este espacio": sobre "te recomienda", hacen que una recomendación verdadera parezca publicidad engañosa.
- Si corresponde algún aviso de espacio pago frente a quien recibe, se define en la consulta con el abogado ya anotada como pendiente en el handoff de exchanges del 29/11. No agregarlo por cuenta propia.
- Criterio: "recomendamos", en voz de la web, queda solo para lo que no es pago (Bitrefill). En el espacio pago recomienda quien regala, y solo si lo eligió. Nunca afirmar que quien regaló "usa" o "confía en" el exchange.
- El plus también alcanza a **quien entró por el link del exchange** y mira la sección sin haber recibido un regalo: ahí va "Te invita {Exchange}, una plataforma para comprar y vender bitcoin." (`exchange.franja`), con el mismo botón.

## 5. Pregunta a quien regala
Solo le aparece a quien llegó por el link de un exchange (origen `ex:<slug>`, exchange activo).

> **¿Querés recomendarle {Exchange} a quien recibe?**
> ◯ **Sí:** vos recomendás {Exchange}.
> ◯ **No:** solo se nombra a {Exchange}.

- **Obligatoria, sin opción elegida por defecto.** No se sigue sin elegir.
- La respuesta viaja en la tarjeta cifrada, junto a `ex`. El servidor no la conoce.

## 6. Panel del exchange (área de empresas): que la vista previa coincida con la web
Pedido expreso de Rodolfo: lo que el exchange ve en «Así se va a ver» tiene que corresponder con lo que la web muestra.

**Verificado el 30/11 (commit 51e6896):** la vista previa de `exchangeCuenta.tsx` muestra la franja y el bloque de «¿No tenés bitcoin?» con las mismas clases y textos que `ui.tsx` y `give/SinBitcoin.tsx`. Coincide.

**A sumar:**
- **Tercera vista previa: el bloque de "Vendelos"**, con el mismo componente que use la sección real (nunca una copia). Las **dos variantes** (Sí / No), con un nombre de ejemplo y, en la del Sí, la aclaración de abajo.
- **La ven todos los exchanges**, tengan o no el plus.
- **Su propia línea de "dónde"**, porque este bloque lo ve quien recibe y `ex.cuenta.vistaAyuda` no vale acá. Propuesta: "Cuando quien recibe un regalo armado por tu link mira qué hacer con sus bitcoins:".
- **Mostrarle la pregunta** del punto 5, para que entienda de dónde sale cada variante.
- **Renombrar en la vidriera** (`ex.vidriera.vender`): la sección se llama «Vendelos», no «Quiero vender». Propuesta: "Tu exchange en «Vendelos», para quien recibe un regalo armado por tu link."
- Regla para adelante: cualquier lugar nuevo donde aparezca la marca de un exchange suma su vista previa en el panel, con el componente real.

## 7. Franja para quien regaló, en el mismo link
- **Cómo se reconoce:** por la sesión, no por el link (que lo tienen los dos). Si el navegador tiene la cuenta abierta y el regalo está entre los suyos, es quien lo hizo. La comprobación la hace **el navegador**, no el servidor, para que siga funcionando con la data cifrada por la passkey. Hoy la página del regalo no distingue.
- **Regalo sin abrir:** "**Este regalo lo hiciste vos. Todavía no lo abrieron.**" · "Volver a mandarlo" · "Verlo en mi panel". "Volver a mandarlo" abre el paso de compartir que ya existe (WhatsApp, mail, copiar, tarjeta).
- **Regalo abierto por quien recibía:** "**Este regalo lo hiciste vos. Ya lo abrieron.**" · "Verlo en mi panel" · "Regalar de nuevo".
- **Regalo recuperado por él:** "**Este regalo lo recuperaste.**" · "Verlo en mi panel".
- Con la franja, quien regaló **no** ve lo que es del otro: ni el mensaje de agradecimiento ni la sección.
- **La franja no da poderes.** Recuperar o editar sigue siendo desde el panel, con su passkey.
- **Sin sesión**, ve la página como cualquiera, igual que hoy.
- No se manda a quien regaló directo al panel al abrir el link. La cancelación sigue sin avisarle a quien recibe.

## 8. Reglas para los sitios de terceros
- **Todos:** link simple en pestaña nueva. Nada incrustado, ni scripts, ni logos servidos desde su origen. `Referrer-Policy: no-referrer`.
- **Bitrefill:** sin código de afiliado ni de referido (ofrecieron activar comisiones cuando Rodolfo quiera; si se activan, la aclaración se cambia **antes**). Link a la portada, que detecta el país; no usar `/auto` ni rutas por país. Solo texto, sin logo. No se integra su API y no se explica cómo usarla: eso lo aprende en Bitrefill.
- **bitcoin.org:** verificada `https://bitcoin.org/en/exchanges`. Usar la versión en el idioma de la página; **confirmar las direcciones** de español, portugués e italiano, y si alguna no existe va la de inglés. **Antes de publicar**, mirar los listados de dos o tres países (por ejemplo España, Italia y Estados Unidos): si están claramente viejos o vacíos, **no se publica ese botón**, "Vendelos" queda solo con su texto en esos países y se le avisa a Rodolfo. Se descartó Cryptoradar por tener acuerdos de afiliado.
- **CriptoYa y BTC Map:** como arriba.
- El barrido sigue teniendo una sola salida, a la dirección que pega quien recibe (regla 3 de `docs/operacion.md`).

## 9. Idiomas
Las traducciones de portugués e italiano fueron **leídas y aprobadas por Rodolfo** (1/12).

### Cuidados
1. **Título y texto de cada tarjeta se traducen juntos:** la preposición del texto depende del verbo del título ("Swap it" → "For…", "Convertili" → "In…").
2. **"Atesoralos"** no tiene una palabra equivalente en todos. En portugués el título es más largo: prever dos líneas.
3. **"No cobramos nada por recomendarla"** no va literal en inglés ("we don't charge" suena a que le cobramos al usuario).
4. **Italiano:** no usar "raccomandazione" (suena a favor o acomodo). Va "consigliare / consiglio".
5. **Inglés:** "gift card" es la tarjeta de una tienda; no usarlo para la tarjeta del regalo.
6. **Singular y plural de "bitcoin":** seguir la convención de cada idioma en la web (inglés singular, portugués plural, italiano invariable).
7. **Español con tú:** cambia el acento de los títulos.
8. `{De}` y `{Exchange}` se insertan sin artículo; en portugués el exchange lleva artículo femenino, como ya hace `exchange.comprar`.
9. Para "panel" y otros nombres de pantallas, usar el término que cada idioma ya tiene.

### Español con tú (solo lo que cambia)
- Títulos: **Atesóralos** · **Gástalos en tu zona** · **Canjéalos** · **Véndelos**
- Subtítulo: "Si sientes que llegó el momento de gastarlos"
- Pie de Atesóralos: "¿Los mandaste a un exchange? Pásalos a tu propia billetera →"
- BTC Map: "…Búscalos en BTC Map, un mapa abierto y gratuito."
- Véndelos: "Puedes hacerlo entre pares (P2P) o en un exchange de tu confianza." · "CriptoYa compara precios entre plataformas. Vendes en la que elijas."
- Exchange: "…Puedes probarla tú también."
- Pregunta: "¿Quieres recomendarle {Exchange} a quien recibe?" · "Sí: tú recomiendas {Exchange}."
- Franja: "Este regalo lo hiciste tú. …"
- «¡Listo!»: "Ver qué más puedes hacer" · "Guarda este link: es la tarjeta de tu regalo, y aquí vas a encontrar qué hacer con tus bitcoins."

### English
- Title: **What do I do with my bitcoin?** · Tag: "What we recommend"
- **Treasure it** — "Bitcoin makes a good treasure because:"
  - "**It's scarce:** there will never be more than 21 million."
  - "**It's good money:** you can divide it, send it anywhere in the world, and it can't be counterfeited."
  - "**It's yours alone:** while it's in your wallet, no one can freeze it or take it away."
  - "**It doesn't expire:** years can go by and it will still be there, untouched."
  - "In short, it may be the only money that is truly scarce, truly yours, and doesn't depend on any government or company. That's why so many people choose to hold it for the long term: a great treasure to leave to your loved ones or to spend later on."
  - Foot: "Sent it to an exchange? Move it to your own wallet →"
- Subtitle: "If you feel it's time to spend it"
- **Spend it near you** — "Some shops accept bitcoin. Find them on BTC Map, a free, open map." · "See the map" · "The map may be out of date."
- **Swap it** — "For gift cards and phone top-ups. We recommend trying Bitrefill." · "Go to Bitrefill" · "We earn nothing for recommending it. Purchases are between you and Bitrefill."
- **Sell it** — "You can do it peer to peer (P2P) or at an exchange you trust."
  - CriptoYa: "See prices on CriptoYa" · "CriptoYa compares prices across platforms. You sell on the one you choose."
  - bitcoin.org: "See exchanges in your country" · "It's a list from bitcoin.org. It doesn't compare prices."
- Exchange, yes: "**{De} recommends {Exchange},** a platform to buy and sell bitcoin. You can try it too." · no name: "**The person who gave you this gift recommends {Exchange},** …" · note: "This is a real recommendation from {De}." / "…from the person who gave you this gift."
- Exchange, no: "**This gift was made through a link from {Exchange},** a platform to buy and sell bitcoin."
- Button: "Go to {Exchange}"
- Question: "**Do you want to recommend {Exchange} to the person receiving this gift?**" · "**Yes:** you recommend {Exchange}." · "**No:** {Exchange} is only mentioned."
- Giver strip: "**You made this gift. It hasn't been opened yet.**" · "Send it again" · "See it in my panel" — "**You made this gift. It has been opened.**" · "Give again" — "**You took this gift back.**"
- Done screen: "See what else you can do" · "Keep this link: it's the card that came with your gift, and where you'll find what to do with your bitcoin."

### Português (Brasil)
- Título: **O que eu faço com meus bitcoins?** · Etiqueta: "O que recomendamos"
- **Guarde como um tesouro** — "O Bitcoin é um bom tesouro porque:"
  - "**É escasso:** nunca vai existir mais de 21 milhões."
  - "**É dinheiro bom:** dá para dividir, mandar para qualquer lugar do mundo e não pode ser falsificado."
  - "**É só seu:** enquanto estiver na sua carteira, ninguém pode congelar nem tirar de você."
  - "**Não vence:** podem passar anos e eles vão continuar lá, intactos."
  - "Em resumo, talvez seja o único dinheiro realmente escasso, seu e que não depende de nenhum governo nem empresa. Por isso tanta gente escolhe guardá-lo a longo prazo: um grande tesouro para deixar para os seus ou para gastar mais adiante."
  - Pé: "Mandou para uma exchange? Passe para a sua própria carteira →"
- Subtítulo: "Se sentir que chegou a hora de gastar"
- **Gaste perto de você** — "Há comércios que aceitam bitcoin. Procure no BTC Map, um mapa aberto e gratuito." · "Ver o mapa" · "O mapa pode estar desatualizado."
- **Troque** — "Por gift cards e recargas. Recomendamos experimentar a Bitrefill." · "Ir para a Bitrefill" · "Não ganhamos nada por recomendar. As compras são entre você e a Bitrefill."
- **Venda** — "Você pode fazer isso entre pessoas (P2P) ou numa exchange de sua confiança."
  - CriptoYa: "Ver preços no CriptoYa" · "O CriptoYa compara preços entre plataformas. Você vende na que escolher."
  - bitcoin.org: "Ver exchanges do seu país" · "É uma lista do bitcoin.org. Não compara preços."
- Exchange, sim: "**{De} recomenda a {Exchange},** uma plataforma para comprar e vender bitcoin. Você também pode experimentar." · sem nome: "**Quem te presenteou recomenda a {Exchange},** …" · nota: "A recomendação é real e é de {De}." / "…e é de quem te presenteou."
- Exchange, não: "**Este presente foi feito a partir de um link da {Exchange},** uma plataforma para comprar e vender bitcoin."
- Botão: "Ir para a {Exchange}"
- Pergunta: "**Quer recomendar a {Exchange} para quem recebe?**" · "**Sim:** você recomenda a {Exchange}." · "**Não:** a {Exchange} é só mencionada."
- Faixa de quem presenteou: "**Foi você que fez este presente. Ainda não abriram.**" · "Mandar de novo" · "Ver no meu painel" — "**Foi você que fez este presente. Já abriram.**" · "Presentear de novo" — "**Você recuperou este presente.**"
- Tela final: "Ver o que mais você pode fazer" · "Guarde este link: é o cartão do seu presente, e é aqui que você vai encontrar o que fazer com seus bitcoins."

### Italiano
- Titolo: **Cosa faccio con i miei bitcoin?** · Etichetta: "Quello che ti consigliamo"
- **Conservali** — "Bitcoin è un buon tesoro perché:"
  - "**È scarso:** non ce ne saranno mai più di 21 milioni."
  - "**È buon denaro:** si divide, si manda in qualsiasi parte del mondo e non si può falsificare."
  - "**È solo tuo:** finché è nel tuo portafoglio, nessuno può congelarlo né togliertelo."
  - "**Non scade:** possono passare anni e saranno ancora lì, intatti."
  - "In sintesi, è forse l'unico denaro davvero scarso, tuo e che non dipende da nessun governo né azienda. Per questo tanta gente lo sceglie per conservarlo a lungo: un grande tesoro da lasciare ai tuoi o da spendere più avanti."
  - Piè: "Li hai mandati a un exchange? Spostali nel tuo portafoglio →"
- Sottotitolo: "Se senti che è arrivato il momento di spenderli"
- **Spendili vicino a te** — "Ci sono negozi che accettano bitcoin. Cercali su BTC Map, una mappa aperta e gratuita." · "Vedi la mappa" · "La mappa potrebbe non essere aggiornata."
- **Convertili** — "In buoni regalo e ricariche. Ti consigliamo di provare Bitrefill." · "Vai su Bitrefill" · "Non guadagniamo nulla consigliandola. Gli acquisti sono tra te e Bitrefill."
- **Vendili** — "Puoi farlo tra privati (P2P) o in un exchange di cui ti fidi."
  - CriptoYa: "Vedi i prezzi su CriptoYa" · "CriptoYa confronta i prezzi tra le piattaforme. Vendi su quella che scegli."
  - bitcoin.org: "Vedi gli exchange del tuo paese" · "È un elenco di bitcoin.org. Non confronta i prezzi."
- Exchange, sì: "**{De} ti consiglia {Exchange},** una piattaforma per comprare e vendere bitcoin. Puoi provarla anche tu." · senza nome: "**Chi ti ha fatto questo regalo ti consiglia {Exchange},** …" · nota: "Il consiglio è vero ed è di {De}." / "…ed è di chi ti ha fatto il regalo."
- Exchange, no: "**Questo regalo è stato creato da un link di {Exchange},** una piattaforma per comprare e vendere bitcoin."
- Pulsante: "Vai su {Exchange}"
- Domanda: "**Vuoi consigliare {Exchange} a chi riceve?**" · "**Sì:** sei tu a consigliare {Exchange}." · "**No:** {Exchange} viene solo nominato."
- Fascia per chi ha regalato: "**Questo regalo l'hai fatto tu. Non l'hanno ancora aperto.**" · "Invialo di nuovo" · "Vedilo nel mio pannello" — "**Questo regalo l'hai fatto tu. L'hanno già aperto.**" · "Regala di nuovo" — "**Hai recuperato questo regalo.**"
- Schermata finale: "Vedi cos'altro puoi fare" · "Conserva questo link: è il biglietto del tuo regalo, e qui troverai cosa fare con i tuoi bitcoin."

## 10. Orden sugerido
1. Página de la sección con sus textos en todos los idiomas, y su integración en «¡Listo!» y en el link del regalo abierto. Incluye que la guía de BlueWallet se pueda abrir suelta.
2. Franja para quien regaló.
3. Pregunta a quien regala, bloque del exchange y tercera vista previa del panel.

Diseño: ver la maqueta. Atesoralos como bloque grande; las tres opciones como tarjetas más chicas, cada una con un ícono de trazo propio. Mobile first, línea Confeti.

## 11. ABIERTO (consultar con Rodolfo; ninguno frena el punto 1 del orden)
- Dirección de la página de la sección.
- En qué paso va la pregunta del punto 5. Propuesta: al final del paso de nombre y mensaje.
- Si la pregunta se hace aunque el exchange no tenga el plus. Propuesta: sí, igual que el código `ex`, para que valga al activarlo.
- Regalos ya armados con `ex` y sin respuesta. Propuesta: tratarlos como "No".
- Redacción final de las dos propuestas del punto 6 (línea de "dónde" y renglón de la vidriera) y su traducción.
- El exchange carga un solo link ("web o link de compra"): si hace falta uno aparte para vender.
- Logo de Bitrefill: hoy solo texto. Hay permiso y logos en Drive ("RegalaleBitcoin - logos de terceros"); si se usa, va servido desde nuestro origen.

## 12. Descartado
- En la sección: aviso de que el precio sube y baja, y las 12 palabras.
- En Bitrefill: explicar cómo usarla, el camino de cargar saldo sin billetera y cualquier link desde el paso de la billetera.
- En el exchange: la etiqueta "Espacio patrocinado", la línea "{Exchange} paga por este espacio", y cualquier leyenda que afirme que quien regaló usa o confía en el exchange.
- En BTC Map: aviso sobre Lightning o recomendar una segunda billetera.
- Cryptoradar como comparador fuera de los países de CriptoYa.
- Mandar a quien regaló directo al panel al abrir el link.
