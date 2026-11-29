# Plan: exchanges — link de invitación (versión gratis)

Responde a `docs/handoff/2026-11-29/exchanges-link-de-invitacion.md` (v2, Estado: DISEÑO).
Revisado contra `main` (1e3a354). **No se implementó nada.** Todo lo de acá es propuesta.

---

## 1. Resumen

- **Es factible sin tocar el regalo, las listas, los precios ni el reclamo.** Casi todo se apoya
  en piezas que ya existen:
  - el origen de la visita recordado 7 días (`origen.ts`, 24/11);
  - los contadores del embudo (`embudo.ts`);
  - las cuentas con passkey;
  - el logo de los cupones (se prepara en el navegador y se sirve desde nuestro dominio);
  - la tarjeta cifrada con el link.
- **Estimación:** unos **12 a 16 días de trabajo de Code** para todo lo gratis, más la cuenta
  del exchange, la vidriera y los números en el admin. No incluye la parte visible del plus
  pago, que el handoff deja para después.
- **Dos cosas chocan con reglas vigentes** y necesitan tu OK explícito (§5):
  1. `docs/contenido.md` dice «sin recomendar exchanges», con una sola excepción: CriptoYa.
  2. Guardar el código del exchange **en claro** en cada regalo contradice el criterio del 24/11
     («ningún regalo lleva de qué campaña vino»). Propongo guardarlo **dentro de la tarjeta
     cifrada** (§3.5): resuelve las dos cosas y uno de los ABIERTOS.
- **Bloquea afuera del código:** el abogado (RG 1172/2026 y el espacio pago frente a quien
  recibe), antes de activar el primer exchange en producción.

---

## 2. Qué hay hoy (lo que se reusa)

| Pieza | Dónde | Para qué sirve acá |
|---|---|---|
| Origen de la visita, 7 días en el navegador | `apps/web/src/origen.ts` | El link del exchange es un origen más (`ex:<slug>`). La recomendación dura lo mismo, como pide el handoff. |
| Embudo por campaña (contadores por semana y origen) | `apps/api/src/embudo.ts`, `docs/eventos.md` | Visitas, regalos armados y regalos con fondos por exchange **ya salen solos** con el origen `ex:<slug>`. Falta un evento: `clic_comprar`. |
| Cuentas con passkey y mail | `accounts.ts`, `accountRoutes.ts` | El exchange crea su usuario igual que cualquiera. Falta marcarla como «de empresa». |
| Logo de cupones | `cupones_logos`, AdminCobro | Mismo pipeline: PNG preparado en el navegador, sin metadatos, hasta 300 KB, servido desde nuestro dominio (no rompe la CSP). |
| «¿No tenés bitcoin?» | `apps/web/src/give/SinBitcoin.tsx` | Es el «quiero comprar» del handoff: ahí va el exchange primero. |
| País aproximado sin consultar a nadie | `content/temporada.ts` (`browserCountry`) | Hoy solo distingue AR, UY, CL, MX, ES, BR, PT, IT y US; el resto queda como «INT». **Hay que sumar GT, HN, SV y CR** (zonas horarias de Centroamérica) para Coincaex. |
| Tarjeta cifrada con el link | `packages/core/src/card.ts` | Lugar para el código del exchange (§3.5). |
| «Quiero vender» | **No existe todavía** | Hoy hay solo una línea en la pantalla final del reclamo. Como el plus no se construye ahora, no hace falta crearlo en esta etapa. |

---

## 3. Etapas

### 3.1 Datos y admin (2–3 días)
- Tabla `exchanges` con nombre, slug, cuenta dueña, link de compra, países (lista cerrada de
  códigos), estado (pendiente / activo / pausado), plus pago (sí/no), creado y aprobado.
- Logo en `exchanges_logos`, igual que el de cupones.
- En el admin: lista de exchanges, ver el pedido, aprobar, pausar y marcar el plus. Cada cambio
  queda en el registro del admin.
- Endpoint público `GET /api/exchanges/:slug` que responde **solo si está activo**: nombre, logo,
  link de compra y países. Si es desconocido o no está aprobado, 404 y la web se ve normal.

### 3.2 Cuenta del exchange (3–4 días)
- Desde el panel, «Soy un exchange»: carga nombre, logo, link de compra y países.
- Vista previa de la franja y del bloque de comprar con su marca. Usa los mismos componentes que
  la web, así lo que ve es lo que va a salir.
- Botón «Pedir activación», que te avisa por mail.
- Hasta que lo aprobás, nada es público.
- Validaciones:
  - el link de compra tiene que ser `https://`;
  - el nombre, de 2 a 40 caracteres;
  - el slug sale del nombre y lo podés corregir al aprobar.

### 3.3 Link, franja y «quiero comprar» (2–3 días)
- **Link** `regalalebitcoin.com/de/<slug>`: anota el origen `ex:<slug>` y lleva a la home. Un link
  de exchange manda sobre el origen recordado, igual que un link de campaña.
- **Franja** arriba de la home y de las páginas, para quien entra por ese link y mientras dure el
  origen: logo, nombre y la leyenda. Es la home de siempre, sin colores del exchange.
- **«¿No tenés bitcoin?»:** el exchange va primero, con la leyenda y su link de compra. Las
  opciones de siempre (stablecoins, banco o P2P y CriptoYa) quedan debajo, completas.
- **Solo en los países donde opera.** Si el país aproximado no coincide, no se ve nada.
- **Al abrir un regalo no cambia nada:** la billetera propia sigue siendo lo principal.
- El link de compra se abre con `rel="noopener noreferrer"`, sin parámetros nuestros ni datos de
  la persona.
- vos, tú, pt, en e it.

### 3.4 Números (1 día)
- Evento nuevo `clic_comprar` en la lista cerrada del embudo.
- En el admin, una tabla por exchange: visitas por su link, regalos armados, regalos con fondos y
  clics a comprar. Son los totales semanales que ya existen, filtrados por `ex:<slug>`.
- Nunca por persona.

### 3.5 El código viaja con el regalo (1–2 días)
- **Propuesta: dentro de la tarjeta cifrada**, como el «equivale a…»:
  `"ex": "<slug>"` opcional en el JSON. Las tarjetas anteriores y el vector no cambian.
- Por qué cifrado y no en claro:
  - El servidor no sabe qué regalos vinieron de qué exchange. Eso respeta el criterio del 24/11
    y el handoff («nada puede reducir la privacidad»).
  - Quien recibe lo lee al abrir con el link: justo cuando hace falta para «Quiero vender».
  - Resuelve el ABIERTO de «dónde vive el código si los datos quedan cifrados».
- Se guarda siempre que el regalo se arma con el origen `ex:<slug>` vigente, con el plus prendido
  o no.
- **Límite honesto:** si después se quiere contar «regalos de este exchange que se abrieron»
  desde el servidor, no se va a poder. Ese número sale del embudo (`regalo_abierto` con el origen
  de quien recibe), no del regalo.

### 3.6 Vidriera «lo que viene» (1 día)
- En la cuenta del exchange, debajo de lo activo, las funciones pagas apagadas, con una línea de
  descripción cada una, sin precios ni fechas:
  - primero en «Quiero vender»;
  - números de su link;
  - envíos masivos;
  - créditos;
  - página con su marca;
  - tarjetas en lote.
- Cada una tiene «Me interesa», que te manda un mail: qué exchange y qué función, nada más. Con
  límite de pedidos.

### 3.7 Pruebas y textos (2 días)
- Tests de API: aprobación, lista cerrada, 404 de lo no aprobado y países.
- Tests de web: origen `ex:` y país.
- e2e:
  - un exchange se registra, lo aprobás, alguien entra por su link y ve la franja y el bloque
    primero;
  - desde otro país no ve nada;
  - al abrir un regalo, la billetera sigue siendo lo principal.
- Política de privacidad y términos: la recomendación gratis no implica pago y el plus sí. Va con
  el texto del abogado.

**Total: 12 a 16 días**, en este orden. La etapa 3.5 se puede hacer antes, sola, si querés que
los regalos guarden el código desde el día uno.

---

## 4. Riesgos

1. **Regla de contenido.** Nombrar un exchange va contra `docs/contenido.md`. Hace falta tu
   excepción explícita, como la de CriptoYa, y anotarla ahí.
2. **Regulación.** Recomendar un exchange por país (RG 1172/2026) y el espacio pago frente a
   quien recibe. Ya está en «Pendiente fuera del código». No activaría ningún exchange en
   producción sin el visto bueno del abogado.
3. **País aproximado.** Sale de la zona horaria y del idioma del navegador: alguien de Guatemala
   con el celular configurado en otra zona no lo ve, y alguien de otro país con zona de Guatemala
   sí. Para «solo donde opera» alcanza, pero no es exacto. Por IP sería más preciso, y la
   propuesta es no hacerlo (ABIERTO del handoff).
4. **Suplantación.** Cualquiera puede crear una cuenta «Coincaex». La aprobación manual lo frena.
   Exigir un mail del dominio del exchange (ABIERTO) lo hace más difícil.
5. **Logo.** Puede traer cualquier imagen. Lo mirás al aprobar y queda pausable.
6. **Link de compra.** Si el exchange lo cambia a algo malicioso, afecta a todos. Propuesta: un
   cambio de link vuelve el exchange a «pendiente» hasta que lo apruebes de nuevo.
7. **Una sola passkey por cuenta** (ABIERTO). Sin fondos en juego el riesgo es bajo, pero si
   pierde la passkey pierde la cuenta. Ya hoy se pueden sumar más passkeys, así que no hay que
   construir nada.

---

## 5. Lo que necesito que decidas

| # | Pregunta | Propuesta |
|---|---|---|
| E1 | ¿Aprobás la excepción a «sin recomendar exchanges», solo para exchanges aprobados por vos y en los dos lugares del handoff? | Sí, anotada en `docs/contenido.md`. |
| E2 | ¿El código del exchange va dentro de la tarjeta cifrada en vez de en claro? | Sí (§3.5). |
| E3 | Forma del link | `regalalebitcoin.com/de/<slug>` |
| E4 | Leyenda de la franja | La tuya es «Fuiste invitado por *Exchange*, plataforma para comprar y vender tus bitcoins.». «Invitado» queda en masculino; la alternativa del handoff no tiene ese problema: «Te invita *Exchange*, una plataforma para comprar y vender bitcoin». Propongo la segunda. |
| E5 | ¿Exigimos mail del dominio del exchange? | Sí, salvo excepción que apruebes vos. |
| E6 | ¿Un cambio en el link de compra lo vuelve a «pendiente»? | Sí. |
| E7 | ¿Arranco ya con la etapa 3.5, para que los regalos guarden el código desde ahora? | Sí, es chica y no se ve. |

Lo demás ABIERTO del handoff (leyenda del plus, país de quien recibe y texto de «Quiero vender»)
no hace falta ahora: es de la parte paga.
