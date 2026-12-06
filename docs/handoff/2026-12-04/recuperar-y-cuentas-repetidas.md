# Handoff 4/12/2026 (v2, PARA INTEGRAR): botón de recuperar y cuentas repetidas

Estado: INTEGRADO EN EL CÓDIGO, SIN PUBLICAR: los textos en castellano esperan la confirmación de la responsable (ver «Notas de la integración»).

> Reemplaza a la versión anterior del mismo día (marcada REEMPLAZADO). Único cambio: en aj-016 se suma la tercera medida, la marca en el navegador.

Decidido por Rodolfo en el chat del 4/12/2026. Son 2 ajustes, con el mismo número que tienen en el tablero de pruebas (https://claude.ai/artifact/FudZHobVY5P9pkLkmNY7ZA). Complementa el handoff del 3/12 («ajustes de QA, primera vuelta iPhone»); no lo reemplaza.

**Pedido a Code**

- Rige `docs/operacion.md` completo. aj-015 toca fondos: el recupero lo firma el navegador de quien regala, la transacción tiene una sola salida y el servidor solo retransmite lo ya firmado. Si algo de lo pedido no se puede hacer así, frenar y consultar a Rodolfo.
- **Nombrar el número del ajuste en el commit o en el PR** y, al integrar, dejar al pie la línea `INTEGRADO: aj-015, aj-016`. El tablero usa esa mención para pedirle a quien prueba que vuelva a probar.
- Textos nuevos en los cinco idiomas (es con vos, es con tú, en, pt, it). Los textos en castellano son propuestas: Rodolfo los confirma antes de publicar.
- Las ubicaciones en el código son las que encontré leyendo el repo en `af0cf7d`. Verificarlas antes de tocar.

---

## aj-015 — Botón «Recuperar» para un regalo común

**Qué pasa hoy.** En el panel (`apps/web/src/panel/PanelPage.tsx`), cada regalo ofrece ver la tarjeta, ver el link, editar, terminar de pagar, descartar y recordatorio. El único recupero visible es «Recuperar con mi billetera» (`avanzado.recuperar.boton`, alrededor de la línea 496), que aparece solo cuando `g.rutaRecupero != null`, es decir, en los regalos armados con la opción avanzada. Para un regalo común no encontré ningún botón: hoy quien regaló tiene que abrir su propio link con las 4 palabras, como si fuera quien recibe. La franja «Este regalo lo hiciste vos. Todavía no lo abrieron» (`franja.regalador.*`) ofrece «Volver a mandarlo» y «Verlo en mi panel», no recuperarlo.

La web promete el recupero en `guardar.texto`, en `precios.fila.recupero` y en `arrep.aclaraRegalo` («lo recuperás desde tu panel»). Si existe un camino que no vi, anotarlo acá y ajustar solo lo que falte.

**Decisión de Rodolfo.** Agregar el botón en la administración de la tarjeta, que diga «Recuperar», donde se ponga directamente la dirección y se recupere. Siempre a una dirección nueva que escribe la persona: **no** se ofrece devolver a la dirección de origen (si pagó desde un exchange, esa dirección no es suya; además puede haber varias, o la billetera puede estar perdida).

**Qué hacer.**

1. En el panel, en los regalos en estado `activo` («Listo para abrir») que nadie abrió, sumar el botón **«Recuperar»**.
2. Al tocarlo, una pantalla corta:
   - Título propuesto: «Recuperar el regalo para {nombre}».
   - Una línea: «Vuelve a tu billetera. Quien iba a recibirlo no recibe ningún aviso; si después intenta abrirlo, va a ver que lo recuperaste.»
   - Campo «Una dirección de tu billetera», con botón «Pegar».
   - Al validar la dirección, mostrarla **resaltando el inicio, el medio y el final** (por ejemplo, tres tramos en negrita o con color, y el resto atenuado), con el texto «Revisá estos tres tramos contra tu billetera».
   - «Vuelven {monto}. Comisión de la red: {comision}.»
   - Botón de confirmar. Al terminar: «Listo: el regalo vuelve a tu billetera.»
3. En la franja del propio link, cuando todavía no lo abrieron, sumar **«Recuperarlo»** junto a las dos opciones que ya hay; lleva a la misma pantalla.
4. El mismo resaltado de inicio, medio y final en la pantalla donde quien **recibe** un regalo confirma su dirección (hoy pide revisar principio y final).
5. El regalo queda en estado `recuperado`, como hoy.

**Queda igual.**

- Sin aviso a quien iba a recibirlo. Si entra al link, ve el mensaje de `reclamo.estado.recuperado`.
- «Recuperar con mi billetera» sigue para los regalos de la opción avanzada.
- No se puede recuperar un regalo ya abierto.

**Texto opcional, a confirmar por Rodolfo.** `reclamo.estado.recuperado` dice hoy «Quien te hizo este regalo recuperó los fondos. Si querés, podés contactarlo.» Propuesta: «Quien te hizo este regalo decidió recuperarlo. Si querés, podés contactarlo.» No cambiarlo sin su confirmación.

**Se da por bueno cuando.** Se hace un regalo, no se abre, se toca «Recuperar» en el panel, se pega una dirección, los tres tramos resaltados coinciden con la billetera, llegan los fondos menos la comisión de red, el panel muestra «Recuperado» y el link muestra el mensaje a quien iba a recibirlo. En iPhone (Safari y Chrome) y en compu.

---

## aj-016 — Que una misma persona no junte regalos gratis con cuentas repetidas

**Qué pasa hoy.** Matías avisó que se pueden crear cuentas sin límite inventando mails. Es así:

- `apps/api/src/accountRoutes.ts`, `POST /api/cuenta/registro` (línea 118): con passkey, la cuenta se crea con cualquier mail, `createAccount` llama a `grantWelcome` y se puede regalar enseguida. El mail de confirmación se manda pero nada depende de él. Este camino no tiene tope de altas por conexión.
- `POST /api/cuenta/registro-mail` (línea 163): la cuenta con solo mail sí tiene `mailAccountLimiter`, 5 altas por hora por conexión.
- `apps/api/src/accounts.ts`, `normalizeEmail` (línea 37): solo quita espacios y pasa a minúsculas. `juan@gmail.com`, `juan+1@gmail.com` y `j.uan@gmail.com` son tres cuentas con la misma casilla.

**Decisión de Rodolfo.** Tres medidas, y solo esas (la tercera se sumó en la v2 de este handoff):

1. **Las variantes de un mismo mail cuentan como una sola cuenta.**
   - Para decidir si una cuenta ya existe, comparar una forma canónica del mail: sin lo que va desde el `+` hasta la `@`, en cualquier dominio; y, para `gmail.com` y `googlemail.com`, además sin puntos en la parte de antes de la `@` y tratando los dos dominios como el mismo.
   - Si la forma canónica ya tiene cuenta, el alta responde igual que hoy cuando el mail ya existe (`cuenta_existente` en el alta con passkey; en el alta por mail, el link para entrar a la cuenta que ya existe).
   - La cuenta guarda y usa el mail tal como la persona lo escribió: los mails se siguen mandando a esa dirección. La forma canónica sirve solo para comparar, guardada como huella, igual que `email_huella`.
   - Las cuentas que ya existen no se tocan ni se unen. Si hoy hay dos cuentas con la misma forma canónica, siguen las dos; la regla vale para las altas nuevas.
2. **Tope de altas por conexión también para las cuentas con passkey.** El mismo mecanismo en memoria que ya usa `mailAccountLimiter`, sin guardar la dirección de internet en ningún lado. Número propuesto: **20 altas por hora por conexión**, configurable. Tiene que ser holgado: en un evento todo el público sale por la misma wifi. Mensaje al llegar al tope, propuesto: «Desde esta conexión se crearon muchas cuentas en la última hora. Probá de nuevo en un rato o con los datos del celular.»

3. **Marca en el navegador: la segunda cuenta creada desde el mismo navegador recibe lo gratis recién al confirmar su mail.**
   - Cuando en un navegador se crea una cuenta o se entra a una, la web deja guardada en ese navegador una marca («acá ya hubo una cuenta»). Es un dato local: no dice quién es, no se manda al servidor salvo como un sí o no en el alta, y no se guarda asociado a la cuenta.
   - Si se crea una cuenta nueva desde un navegador con la marca, el alta se hace igual, pero los regalos de bienvenida no se acreditan en ese momento: se acreditan cuando esa cuenta confirma su mail con el link que ya se le manda (`redeemMailLink`, que hoy marca `verificado`).
   - Mientras tanto, la cuenta ve un aviso. Propuesta: «Para activar tus regalos gratis, confirmá tu mail: te mandamos un link a {email}.», con «Mandármelo de nuevo». Si el cobro está activo y todavía no confirmó, se le ofrece confirmar el mail antes que los packs.
   - La primera cuenta de un navegador no cambia en nada: recibe lo gratis en el momento y regala enseguida, como hoy.
   - Es un freno liviano, a propósito: se saltea con una ventana privada, con otro navegador o borrando los datos del sitio. No hay que endurecerlo con huellas del dispositivo.
   - Efecto conocido y aceptado: en una computadora compartida, la segunda persona tiene que confirmar su mail para tener sus regalos gratis.

**Fuera de este ajuste, por decisión de Rodolfo.**

- Para la primera cuenta de un navegador, lo gratis **no** depende de confirmar el mail: con passkey se sigue regalando enseguida.
- No se guarda la dirección de internet ni ninguna huella del dispositivo por cuenta.
- No se pide teléfono, captcha ni identidad.
- La lista gratis deja de ser parte de la bienvenida y se entrega por código: eso lo configura Rodolfo en el admin («Lo gratis»), no requiere código.
- Canjear un código no exige mail confirmado.

**Se da por bueno cuando.** Con `juan@gmail.com` ya registrado, intentar el alta con `juan+algo@gmail.com`, `j.u.a.n@gmail.com` o `juan@googlemail.com` responde que la cuenta ya existe y no entrega regalos gratis; un mail con `+` de otro dominio se comporta igual; una cuenta nueva con un mail realmente distinto se crea normal. Y la alta número 21 con passkey desde la misma conexión en una hora recibe el mensaje del tope. Y en un navegador donde ya se creó una cuenta, una segunda cuenta con un mail distinto queda sin regalos gratis hasta abrir el link de confirmación, y los recibe al abrirlo; en una ventana privada, la misma alta los recibe en el momento.

---

## Notas de la integración (Code, 4/12/2026)

**aj-015**
- Verificado en `af0cf7d`: no había un botón para recuperar un regalo común.
- **Hallazgo:** el servidor registraba todo barrido como `reclamo`, incluso el recupero avanzado
  («Recuperar con mi billetera»). Un regalo recuperado quedaba «reclamado» y nunca «recuperado».
  Ahora el pedido dice `recupero: true` y el servidor comprueba que el regalo es de quien lo pide,
  por la sesión o por la llave de edición si ya está desvinculado (`ownsGift`). Si no lo es,
  responde 403 y no difunde nada. El barrido se verifica igual que un reclamo: completo y con una
  sola salida. Un recupero que se programa para esperar una comisión más baja también queda
  «recuperado» (migración 051).
- Panel: «Recuperar» en los regalos comunes «Listo para abrir». Pide la passkey y arma la
  billetera del regalo en el navegador desde la clave maestra. Siempre a una dirección nueva.
- Franja del propio link: «Recuperarlo», que lleva a la misma pantalla. Solo aparece si el regalo
  tiene fondos y sigue en la cuenta.
- Tres tramos resaltados (inicio, medio y final, 6 caracteres cada uno) en el recupero y en el
  reclamo de quien recibe, con «Revisá estos tres tramos contra tu billetera.».
- En el recupero se muestra siempre cuánto vuelve, aunque el regalo no muestre su valor a quien
  lo recibe: lo ve quien lo regaló.
- Línea de la pantalla de recuperar (responsable, 5/12): «Los bitcoins vuelven a tu billetera. A
  {nombre} no le avisamos nada; si abre el link más adelante, va a ver que lo recuperaste.» (sin
  nombre: «A quien iba a recibirlo…»).
- `reclamo.estado.recuperado` **no se cambió**: espera la confirmación de la responsable.

**aj-016**
- Huella canónica en `usuarios.email_canonica` (migración 052). Al arrancar, la API completa la
  de las cuentas que ya existen, sin unir ninguna.
- El alta con passkey y el alta por mail comparan contra el mail exacto y contra la forma
  canónica. En el alta por mail, el link va a la cuenta que ya existe, con su propio mail.
- Tope (cambiado por la responsable el 4/12): 20 altas por conexión en 24 horas, con passkey y
  también con solo mail; al llegar, no deja crear hasta 24 h después. Configurable con
  `ALTAS_POR_DIA`. Error `tope_altas`: «Se han creado demasiadas cuentas seguidas. Volvé a
  intentarlo en 24 hs.» (con tú, «Vuelve…»; texto de la responsable, en todos los idiomas).
- Marca `regalale.huboCuenta` en el navegador: se pone al crear una cuenta, al entrar o al
  encontrar una sesión abierta. En un alta nueva viaja solo como `otraCuenta: true`. Con la
  marca, la cuenta queda con `bienvenida_pendiente`, y los regalos gratis se acreditan una sola
  vez, al abrir el link del mail (`redeemMailLink`).
- El aviso «Para activar tus regalos gratis…», con «Mandármelo de nuevo», aparece en «Mi plan» y
  en «sin créditos» al regalar, antes de los packs.

INTEGRADO: (completar al publicar)
