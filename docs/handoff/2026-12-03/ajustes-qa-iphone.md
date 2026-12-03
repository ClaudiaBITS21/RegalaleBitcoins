# Handoff 3/12/2026 (PARA INTEGRAR): ajustes de QA, primera vuelta en iPhone

Estado: INTEGRADO (PR «Ajustes de QA en iPhone», rama `claude/project-thread-q7ohd2`). Notas de la integración al final.

Decidido por Rodolfo en el chat del 3/12/2026, sobre las observaciones que Matías Mudry cargó en el tablero de pruebas (https://claude.ai/artifact/FudZHobVY5P9pkLkmNY7ZA). Son 8 ajustes. Cada uno tiene un número (`aj-NNN`) que es el mismo del tablero.

**Pedido a Code**

- Rige `docs/operacion.md` completo. Ninguno de estos ajustes cambia cómo se derivan claves, cómo se firma, a dónde van los fondos ni qué guarda el servidor. Si para alguno hiciera falta, frenar y consultar a Rodolfo.
- **Nombrar el número del ajuste en el commit o en el PR** (por ejemplo «aj-002: decir qué falta en lista nueva»). Al integrar, dejar al pie de este archivo una línea `INTEGRADO: aj-002, aj-004, …` con los que quedaron publicados. El tablero usa esa mención para avisarle a quien prueba que tiene que volver a probar.
- Los textos nuevos van en los cinco idiomas (es con vos, es con tú, en, pt, it). Los textos en castellano de abajo son propuestas: Rodolfo los confirma o corrige antes de publicar. Sin promesas de precio.
- Las ubicaciones en el código son las que encontré leyendo el repo en `2aea41b`. Verificarlas antes de tocar.
- Se pueden publicar por separado. Orden sugerido: aj-002 (bloquea la prueba de listas), aj-011, aj-004, aj-010, y después el resto.

---

## aj-002 — Lista nueva: «Seguir» queda gris y no dice qué falta

**Qué pasó.** Matías completó el formulario de lista nueva y el botón «Seguir» siguió gris. No pudo crear la lista (iPhone, Chrome). No sabemos qué campo faltaba.

**Qué hay hoy.** `apps/web/src/lists/NewListPage.tsx`, línea 171: `ok` exige para quién, título dentro del límite, ocasión elegida, mensaje dentro del límite y `pesosOk` (si se tilda transferencias: dato de cobro válido, titular y la casilla de compromiso). El botón (línea 224) está `disabled={!ok}` y la pantalla no dice qué falta.

**Qué hacer.**
1. Debajo de «Seguir», mientras `ok` sea falso, mostrar una línea con lo primero que falta. Textos propuestos: «Falta: para quién es la lista», «Falta: el nombre de la lista», «Falta elegir qué festejás», «El nombre es demasiado largo», «El mensaje es demasiado largo», «Falta el dato para recibir transferencias», «Falta el titular de la cuenta», «Falta tildar el compromiso».
2. Revisar si en Chrome de iOS hay algo que deje `ok` en falso con todo completo (autocompletado que no dispara el evento, espacios, teclado predictivo). Si se encuentra una causa, anotarla acá.

**Queda igual.** El texto del compromiso y todo lo de transferencias.

**Se da por bueno cuando.** Con cualquier campo incompleto, la pantalla dice cuál; con todo completo, «Seguir» se habilita en Safari y Chrome de iPhone.

---

## aj-004 — Los regalos gratis: el número sale siempre del admin

**Qué pasó.** En Precios la bajada dice «Empezás con 5 regalos sin costo» y la tabla dice 3 regalos y 1 lista.

**Qué hay hoy.** El 5 está escrito a mano en tres textos de `apps/web/src/i18n/`: `precios.bajada` (es.ts:1030), `plan.bienvenida` (:1144) y `regalar.creditos.bienvenida` (:1157). La tabla de `precios.tsx` toma lo configurado en el admin («Lo gratis (bienvenida)»).

**Decisión de Rodolfo.** Que se modifique siempre según lo que diga el admin.

**Qué hacer.**
1. Los tres textos toman la cantidad de regalos gratis configurada, igual que la tabla.
2. Si lo gratis incluye listas, la bajada lo dice. Propuesta: «Empezás con {n} regalos y {m} lista sin costo.» (con su plural), y sin la parte de listas cuando son 0.
3. Buscar si queda algún otro «5» de bienvenida escrito a mano (otros idiomas, mails, panel) y pasarlo al mismo valor.

**Se da por bueno cuando.** Cambiando lo gratis en el admin, los tres textos y la tabla muestran el mismo número sin tocar código.

---

## aj-005 — Al recibir: avisar de la comisión de red aunque el valor esté oculto

**Qué pasó.** Matías no vio con claridad cuánto se descuenta de comisión de red.

**Qué hay hoy.** En «Confirmá», la caja con `confirmar.recibis` y `confirmar.comision` (es.ts:111-112) se muestra solo si quien regaló eligió mostrar el valor. Si lo ocultó, quien recibe no ve en ningún lado que existe una comisión de red.

**Qué hacer.** Cuando el valor está oculto, mostrar una línea sin montos. Propuesta: «La red de Bitcoin cobra una comisión chica por mover el regalo. No la cobramos nosotros.»

**Queda igual, a propósito.** «Esperar a que baje la comisión» (`confirmar.esperar`) se ofrece solo cuando la tarifa económica es más baja que la normal. Es decisión del equipo; no se toca. Tampoco se toca cómo se arma ni se firma el envío.

**Se da por bueno cuando.** Un regalo con valor oculto muestra la línea, sin ningún monto.

---

## aj-006 — El agradecimiento para copiar no se encuentra

**Qué pasó.** Matías no encontró el botón de agradecimiento.

**Qué hay hoy.** `apps/web/src/claim/ClaimPage.tsx`: la caja «¿Le querés agradecer?» (`listo.gracias.*`, alrededor de la línea 335) aparece solo en el paso `listo`, debajo del bloque de atesorar. Quien vuelve después al link de un regalo ya recibido no la ve.

**Qué hacer.**
1. En la pantalla final, subir «¿Le querés agradecer?» arriba del bloque de atesorar.
2. Mostrarla también cuando quien recibió vuelve al link de un regalo ya recibido.

**Queda igual.** El texto se arma y se copia en el navegador; no se manda nada al servidor.

**Se da por bueno cuando.** Se ve sin deslizar hasta el final en un iPhone, y sigue disponible al volver al link.

---

## aj-010 — Entrar con las 12 palabras desde el panel

**Qué pasó.** Matías no encontró cómo entrar con las 12 palabras: solo le apareció al estar haciendo un regalo.

**Qué hay hoy.** «Entrar con mis 12 palabras» (`guardar.entrarPalabras`) está en `apps/web/src/give/SaveStep.tsx` (líneas 182 y 238). En la entrada al panel (`apps/web/src/panel/PanelPage.tsx`, línea 237 en adelante) no está: ahí las 12 palabras aparecen recién en «¿No tenés el celu a mano? Usá tus 12 palabras» (`panel.reparar.otraForma`, línea 286), después de haber entrado por otro medio.

**Qué hacer.** En la pantalla de entrada al panel, sumar «Entrar con mis 12 palabras» como opción visible, con el mismo comportamiento que ya tiene en el flujo de regalar. No es una función nueva: es ofrecer la que existe en el lugar donde se la busca cuando se perdió o cambió el teléfono.

**Cuidado.** Toca el acceso a la cuenta. Las palabras no salen del navegador, igual que hoy. Si para ofrecerlo en el panel hiciera falta cambiar algo de cómo se guarda o se recupera la cuenta, frenar y consultar.

**Se da por bueno cuando.** Desde `/panel`, sin sesión, se puede entrar con las 12 palabras en un dispositivo que no tiene la passkey.

---

## aj-011 — Retomar el pago de un regalo sin pagar

**Qué pasó.** Con un regalo que quedó sin pagar, Matías no logra volver al punto donde se muestra el QR y la dirección a la que hay que mandar los fondos.

**Qué hay hoy.** En el panel (`PanelPage.tsx`, alrededor de las líneas 430-437), un regalo en estado `esperando` con 0 sats ofrece «Editar mensaje y precio» y «Descartar». No encontré una acción para volver a ver el pago.

**Decisión de Rodolfo.** Se ajusta: poder retomar el pago. No se habilita reenviar un regalo sin pagar.

**Qué hacer.** En esos regalos, sumar «Terminar de pagar», que vuelve a mostrar el QR, la dirección y el monto de ese mismo regalo, con la misma pantalla del paso de pago (incluida la aclaración de por qué no hay Lightning). Sumar una línea de estado: «Todavía no se pagó: nadie puede abrirlo.»

**Cuidado.** Es la pantalla que le dice a alguien a dónde mandar plata. La dirección tiene que ser la del regalo ya creado, obtenida igual que hoy; no se genera un regalo nuevo ni una dirección nueva, y el servidor no pasa a guardar nada que hoy no guarde. Si no se puede hacer así, frenar y consultar.

**Se da por bueno cuando.** Se arma un regalo, se cierra antes de pagar, se entra al panel desde otro momento o dispositivo, se toca «Terminar de pagar», se paga, y el regalo queda fondeado y se puede abrir.

---

## aj-013 — «Equivale a»: no recortar la foto; miniatura que se amplía

**Qué pasó.** Al cargar la foto, la web la recorta sola y el encuadre queda mal.

**Qué hay hoy.** `apps/web/src/give/ownImage.ts` (`processOwnImage`): recorta a la proporción de la tarjeta (al centro, o anclado abajo), achica y vuelve a codificar en un canvas. La foto del «equivale a» se carga desde `apps/web/src/give/EquivaleBlock.tsx` y se muestra al abrir el regalo en `ClaimPage.tsx`.

**Decisión de Rodolfo.** No retocar la foto: mostrarla como miniatura que se pueda ampliar.

**Qué hacer.**
1. Para la foto del «equivale a», no recortar: conservar la imagen entera con su proporción.
2. Mostrarla como miniatura (entera, sin cortar) donde se carga y donde se abre el regalo. Al tocarla, se amplía; se cierra tocando afuera o con un botón.
3. **Mantener** el paso por canvas que achica y vuelve a codificar: es lo que le quita a la foto la ubicación y los datos de la cámara, y limita el peso. Lo único que se saca es el recorte.

**Queda igual.** La imagen propia de la tarjeta del regalo sigue con su recorte actual: este ajuste es solo para la foto del «equivale a». La foto sigue sin ir en la tarjeta ni en la hoja impresa.

**Se da por bueno cuando.** Una foto apaisada y una vertical se ven enteras en miniatura y ampliadas, y el archivo guardado no trae ubicación.

---

## aj-014 — Arrepentimiento: que quede claro que es de una compra, no de un regalo

**Qué pasó.** «Botón de arrepentimiento» en el pie de una web de regalos se lee como «me arrepentí del regalo que hice». Dentro de Precios, junto a los packs, se entiende bien.

**Qué hay hoy.** Link en el pie (`apps/web/src/ui.tsx`, línea 429, `pie.arrepentimiento`), bloque en Precios (`precios.tsx`, líneas 344-347) y página `apps/web/src/arrepentimiento.tsx` (`arrep.*`).

**Decisión de Rodolfo.** Que el link vaya chico, junto a los pies legales; que quede más claro en el momento de comprar packs; y que al entrar a la página aclare que no es para arrepentirse de un regalo sino de una compra.

**Qué hacer.**
1. En el pie, pasar el link al grupo de los legales (privacidad, sin custodia), con el mismo tamaño que esos.
2. En la compra de packs, planes y listas, mostrar la condición de arrepentimiento junto al botón de comprar, no solo al pie de Precios.
3. Arriba de la página de arrepentimiento, antes de todo. Propuesta: «Esto es para arrepentirte de una compra de packs, planes o listas. ¿Te arrepentiste de un regalo que todavía no abrieron? Eso es otra cosa: lo recuperás desde tu panel.», con link al panel.

**Pendiente legal (no frena el desarrollo, sí la publicación del punto 1).** El «botón de arrepentimiento» es una exigencia de defensa del consumidor en Argentina, que pide que sea de acceso fácil y visible. Achicarlo y mezclarlo con los legales puede ir en contra de eso. Rodolfo lo confirma con el abogado antes de publicar el punto 1; los puntos 2 y 3 se pueden publicar ya.

**Se da por bueno cuando.** Quien entra a la página entiende en la primera línea que es para compras, y quien compra un pack ve la condición antes de pagar.

---

## Fuera de este handoff

- **aj-003, términos y condiciones:** no hay página de términos ni aceptación antes de pagar. Depende del texto legal y del abogado. No tocar.
- **aj-007, mensaje cortado en la tarjeta impresa:** se le pidió más detalle a quien probó. Se decide con su respuesta.
- **aj-001, costo en el inicio:** se decidió no sumarlo. Lo que tiene que quedar claro es cuántos regalos gratis quedan al regalar, y eso lo cubre aj-004.
- **aj-009, aj-008, aj-012:** eran errores de la guía de pruebas, no de la web.

## Notas de la integración (3/12/2026)

- **aj-002:** la línea de lo que falta va debajo de «Seguir» (`lists/falta.ts`, con pruebas). Causa en
  Chrome de iOS: no se pudo reproducir sin un iPhone. Dos sospechas: (1) la ocasión no quedó elegida
  (tocar un chip ya elegido lo desmarca, y escribir en «Más ocasiones» sin tocar «Usar…» no elige
  nada), que ahora la pantalla dice; (2) el autocompletado de iOS que no dispara `input`: los campos
  de nombre, para quién, dato y titular escuchan también `change`.
- **aj-004:** `precios.bajada`, `plan.bienvenida` y `regalar.creditos.bienvenida` toman lo gratis de la
  fila «bienvenida» de `/api/productos` (`bienvenida.ts`). Sin ese dato, la bajada va sin número. No
  quedaba otro «5» de bienvenida (mails ni panel).
- **aj-010:** en `/panel` sin sesión, «Entrar con mis 12 palabras» explica el camino (primero el link
  del mail, después las palabras); ya adentro, sin la clave abierta, el panel ofrece escribirlas.
  Las palabras se comprueban contra la dirección de un regalo (o la lista cifrada) y quedan solo en
  memoria: no se guarda ninguna copia de la bóveda ni se manda nada al servidor
  (`openWithWords` en `account.ts`).
- **aj-011:** «Terminar de pagar» reusa la pantalla del paso de pago (`PayStep`). La dirección se
  calcula con la clave maestra y tiene que ser igual a la que tiene el servidor; si no, no se muestra
  (`panel/retomarPago.ts`). Los regalos con recupero avanzado no lo ofrecen (su dirección depende
  también de la billetera). Hoy el paso de pago no tiene una aclaración de por qué no hay Lightning:
  no se agregó.
- **aj-014:** el link del pie pasó junto a los legales **sin esperar al abogado, por pedido de
  Rodolfo (3/12)**. Sigue en todas las páginas (también la de inicio), en Precios y al comprar.

INTEGRADO: aj-002, aj-004, aj-005, aj-006, aj-010, aj-011, aj-013, aj-014
