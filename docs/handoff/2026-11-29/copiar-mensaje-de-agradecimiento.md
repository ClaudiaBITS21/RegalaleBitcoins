# Handoff 29/11/2026: botón "Copiar mensaje de agradecimiento"

Estado: INTEGRADO (commit 1a40775, PR #164, y PR «Equivale a…: la descripción»).
- Hecho: en la pantalla de regalo abierto, el mensaje para el caso sin descripción («¡Mil gracias,
  {De}, por tu regalo en bitcoin! Lo voy a guardar.», sin nombre si no lo hay), editable y con botón
  «Copiar mensaje». Se arma y se copia en el navegador. Sin mención a la web. es (vos y tú), pt, en, it.
- Decisiones de la responsable (29/11): con descripción, redacción B en sus palabras («¡Gracias,
  {De}! Me encantó la idea de las zapatillas Adidas, y que fuera en bitcoin, ¡más! 🤣»; sin nombre,
  «¡Gracias por el regalo! Me encantó la idea…»); solo «Copiar», sin botón de WhatsApp; sin mención
  a la web; se queda «Lo voy a guardar». Con descripción ya está hecho (PR «Equivale a…: la
  descripción»).

Idea de Rodolfo, chat del 29/11/2026. Se apoya en el handoff `2026-11-29 - monto "equivalente a" (FINAL v3).md`. Lo marcado **ABIERTO** se consulta con él antes de implementar.

## Qué es
A quien recibe, después de abrir el regalo, se le ofrece un botón para **copiar un mensaje de agradecimiento** ya armado, que manda por donde quiera (WhatsApp, etc.). La web no envía nada ni guarda el mensaje: solo lo arma en el navegador y lo copia.

## Textos

### Con descripción (regalo con "equivale a")
Idea de Rodolfo: "Gracias [Nombre] por [el/la/los/las] [regalo descripto] equivalente en Bitcoin".

Redacciones propuestas por Claude para que suene natural (**ABIERTO**: elige Rodolfo):
- A. "¡Gracias, {De}, por {el/la/los/las} {descripción}… en bitcoin!"
- B. "¡Gracias, {De}! Me encantó: {el/la/los/las} {descripción}, pero en bitcoin."
- C. "Gracias, {De}, por el equivalente en bitcoin de {el/la/los/las} {descripción}."

Ejemplo (A): "¡Gracias, Rodolfo, por las zapatillas Adidas… en bitcoin!"

### Sin descripción ni foto (monto directo)
Idea de Rodolfo: "Mil gracias por tu regalo en Bitcoin. Lo guardaré".
Propuesta en rioplatense, coherente con el resto de la web: **"¡Mil gracias por tu regalo en bitcoin! Lo voy a guardar."** Con nombre: "¡Mil gracias, {De}, por tu regalo en bitcoin! Lo voy a guardar."

### Solo foto, sin descripción
Igual que sin descripción.

## Reglas
- **Artículo:** sale del mismo selector que usa quien regala (un · una · unos · unas), convertido a definido: un → el · una → la · unos → los · unas → las. Cada idioma con su tabla.
- Sin nombre de quien regala: se omite el nombre ("¡Gracias por…!").
- "bitcoin" en minúscula, como en el resto de los textos.
- El mensaje se puede editar antes de mandarlo: es texto que la persona pega donde quiera. Mostrar el texto a la vista, con el botón "Copiar" al lado.
- **Privacidad:** se arma y se copia en el navegador. El servidor no recibe ni guarda el mensaje, ni a quién se manda.
- **Dónde y cuándo:** en la pantalla de regalo abierto (después del barrido), como acción secundaria. No interrumpe la guía de la billetera.
- i18n: es-AR, en, pt, it.

## ABIERTO
- Cuál redacción (A, B o C) para el caso con descripción.
- Si además de "Copiar" va un botón "Mandar por WhatsApp" (abre WhatsApp con el texto cargado, sin número; la persona elige el contacto).
- Si el mensaje termina con una mención a la web (por ejemplo "regalalebitcoin.com"). A favor: cada agradecimiento difunde la web. En contra: convierte un gracias en publicidad. Propuesta de Claude: no incluirla por defecto.
- "Lo voy a guardar" pone en boca de quien recibe algo que quizás no haga; como el texto es editable, se propone dejarlo.
