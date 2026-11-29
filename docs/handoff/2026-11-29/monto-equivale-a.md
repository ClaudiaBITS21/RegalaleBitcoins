# Handoff 29/11/2026 (FINAL v3): el monto "equivale a…"

Estado: INTEGRADO (commit 1a40775, PR #164; b4f8617, PR #169; y PR «Equivale a…: la foto»).
- Hecho: punto 1, íconos de trazo propios (remera, jean, zapatillas) en los montos sugeridos de 25,
  50 y 100, decorativos y sin texto de equivalencia (`apps/web/src/content/MontoIconos.tsx`). En
  pesos y en sats van en los mismos tres botones (25.000, 50.000, 100.000).
- Decisiones de la responsable (29/11): 1a, la descripción va cifrada en la tarjeta; 1b, campos a la
  vista (no plegados) en «Otro monto»; 1c, con foto y sin descripción dice «esto»; 1d, con 25, 50 y
  100 no se ofrece nada (va directo, sin descripción ni foto); 1e, por encima del tope solo se avisa,
  como siempre; 1f, se ve solo al abrir el regalo (ni WhatsApp ni mail).
- Hecho (etapa 1, commit b4f8617, PR #169): artículo (un · una · unos · unas; en inglés a ·
  some) y texto de hasta 40 caracteres en «Otro monto», con el ejemplo y la vista previa; va dentro de
  la tarjeta cifrada (`docs/derivacion.md`, «Tarjeta»); al abrir, el bloque debajo de la tarjeta; se
  conserva al editar el mensaje desde «Mis regalos».
- Hecho (etapa 2, PR «Equivale a…: la foto»): foto opcional en «Otro monto» (se achica y se le sacan
  los metadatos en el navegador, como la imagen propia), guardada aparte (`fotos_equivale`) y servida
  como archivo inerte en `/api/gifts/:id/foto`; con foto, «estas zapatillas…»; con foto y sin
  descripción, «esto».

Idea y decisiones de Rodolfo, chat del 29/11/2026. **Reemplaza** a las versiones anteriores del mismo día (marcadas REEMPLAZADO). Lo marcado **ABIERTO** se consulta con él antes de implementar.

## La idea
Un gesto: "yo te hubiera regalado unas zapatillas; sé que vos querés bitcoin, así que te regalo bitcoin, pero pensé en esas zapatillas". Quien regala puede decir a qué objeto equivale el monto. **Es una referencia de valor, no un vale de compra**: no se promete que alcance para comprarlo ni se sugiere venderlo.

## 1. Íconos en los montos sugeridos (decidido por Rodolfo)
Al lado de los montos de **25, 50 y 100** (USD) va un ícono:
- **25 → remera**
- **50 → jean**
- **100 → zapatillas**

Sirven para dar escala: "esto es como regalar una remera". Referencia relevada el 29/11/2026: la escala vale a grandes rasgos en EE.UU. y Colombia; en Argentina la ropa de marca es más cara (USD 25 es una remera de local de barrio, USD 100 un jean de marca o zapatillas de entrada), así que el ícono es una orientación, no un precio.

Reglas:
- Íconos de trazo propios, en la línea Confeti. Sin emoji y sin logos ni modelos de marcas.
- Decorativos (`aria-hidden`); el monto sigue siendo el texto del botón.
- Sin texto que afirme equivalencias ("= una remera"): solo el ícono.
- Propuesta de Claude, **ABIERTO**: al elegir uno de esos montos, ofrecer con un toque completar la descripción con "una remera", "un jean" o "unas zapatillas" (ver punto 2). No se completa sola.

## 2. Dónde se carga (quien regala)
En el **paso del monto, dentro del espacio del monto libre**. No es un paso nuevo ni una opción separada: en ese mismo lugar la persona puede poner solo el precio, o sumar una descripción, o sumar una foto, y la web se adapta a lo que haya cargado.

Campos:
1. **Monto** (como hoy): USD, ARS o BTC. Si equivale a un producto, es su precio.
2. **Descripción**, opcional: selector de artículo (**un · una · unos · unas**) + texto corto ("zapatillas Adidas"), propuesto máx. 40 caracteres.
3. **Foto**, opcional. Reusar `processOwnImage` (se achica y se le quitan los metadatos en el dispositivo). Imagen aparte de la de la tarjeta, mismas reglas de guardado y mismo aviso.

**Ejemplo completo a la vista:** en ese espacio se muestra cómo queda el bloque terminado. Antes de que la persona cargue nada, un ejemplo de muestra ("Así lo va a ver"); a medida que escribe, la vista previa real con su texto y su foto.

No se lee ningún link ni se consulta ninguna tienda. (Descartado: extraer precio/imagen de links de e-commerce.)

## 3. Qué entiende la web según lo cargado

| Cargó | Qué muestra a quien recibe |
|---|---|
| Solo monto | Regalo común. Sin bloque. |
| Monto + descripción | "{De} pensó en regalarte **unas** zapatillas Adidas… pero prefirió regalarte su valor en bitcoin." |
| Monto + descripción + foto | Foto + "{De} pensó en regalarte **estas** zapatillas Adidas… pero prefirió regalarte su valor en bitcoin." |
| Monto + foto, sin descripción | Foto + "{De} pensó en regalarte **esto**… pero prefirió regalarte su valor en bitcoin." (propuesta de Claude, **ABIERTO**) |

Artículos (decidido por Rodolfo: con foto "estas zapatillas / este libro"; sin foto "unas zapatillas / un libro"). La web cambia el artículo sola según haya foto: un → este · una → esta · unos → estos · unas → estas. El selector de artículo es lo que permite hacerlo sin IA y evita frases mal armadas. Cada idioma lleva su tabla (en, pt, it).

Sin nombre de quien regala (propuesta de Claude): "Pensaron en regalarte… pero prefirieron regalarte su valor en bitcoin."

Reglas del texto: nunca "hoy", "te alcanza para" ni "con esto te comprás". Cero promesas de precio.

## 4. Dónde se ve (quien recibe)
- **Solo en la página web donde se abre el regalo**, como un bloque debajo de la tarjeta.
- **No va** en la imagen de la tarjeta ni en la tarjeta imprimible.
- Propuesta de Claude, **ABIERTO**: tampoco en el texto de WhatsApp ni en el mail; que se descubra al abrir.

## 5. Reglas
- **Tope por regalo (USD 250):** si el monto lo supera, se avisa ahí mismo como hoy. **ABIERTO** si Rodolfo quiere permitir "una parte de…".
- Descripción y foto: mismos límites y mismo sistema de denuncias que el mensaje y la imagen propia.
- Privacidad: son datos del regalo; siguen el mismo camino que el mensaje y la imagen (incluido el cifrado con passkey cuando se haga). No se usan para estadísticas.
- El contador público y los topes no cambian.
- Cuidar el criterio de pocos pasos y poca información por paso: los campos opcionales no deben agrandar el paso para quien solo pone un monto (**ABIERTO**: si van siempre visibles o plegados bajo una línea tipo "¿Equivale a algo? Contale qué", con el ejemplo al lado).

## Orden sugerido
1. Íconos en 25 / 50 / 100.
2. Descripción con artículo + frase + vista previa (solo texto).
3. Foto opcional y cambio de artículo.
