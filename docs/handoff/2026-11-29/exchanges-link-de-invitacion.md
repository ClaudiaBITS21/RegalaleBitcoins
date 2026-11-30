# Handoff 29/11/2026: exchanges — link de invitación (versión gratis) — v2

Estado: INTEGRADO EN PARTE (commit 88c5797, PR #173). Plan en
`docs/analisis/2026-11-29-plan-exchanges.md`; E1 a E7 aprobados por la responsable el 29/11.
- Hecho: etapas 3.1 a 3.6 del plan (cuenta del exchange en /exchange, aprobación desde el admin,
  link /de/<slug>, franja «Te invita…», primero en «¿No tenés bitcoin?», solo en sus países, el
  código cifrado en la tarjeta, `clic_comprar` en el embudo y los números en el admin, vidriera con
  «Me interesa»).
- Antes de aprobar el primer exchange en producción: el abogado (RG 1172/2026) y los términos.
- Sin construir, como pide el handoff: la parte visible del plus («Quiero vender»).
- Decisión de la responsable (30/11): no se piden datos legales; alcanza con la web del exchange y
  lo que hay que mirar para ver qué tan formal es lo revisamos nosotros. La responsable pide cada
  tanto «analizar todos» (los que quedan sin analizar) o uno en particular: en el admin, «Copiar los
  sin analizar» arma el pedido y cada exchange guarda su análisis interno (sin analizar, ok,
  atención o alerta, con nota y fecha). Nunca es público.

Reemplaza a la versión anterior del mismo día. **Cambio:** aparecer primero en "Quiero vender" deja de ser gratis y pasa al plus pago. Lo gratis es link, franja y "quiero comprar".

**Estado: DISEÑO.** Pedido a Code: leer, revisar factibilidad contra el código actual y devolver un plan por etapas con estimación y riesgos. **No publicar sin OK de Rodolfo.** Lo marcado **ABIERTO** se consulta antes de tocarlo.

Complementa el handoff B2B del 8/11 (envíos masivos, página con marca, créditos). Esto es el escalón de entrada, sin acuerdo comercial: el exchange no paga y es quien difunde el link.

Pantallas de referencia del recorrido del exchange (4 pantallas, celular): https://claude.ai/artifact/2tv1irWfkM4U5wZSHas2dk

## Principios

- Rige `docs/operacion.md` completo. Esto es solo recomendación y enlaces: la web no compra, no vende, no convierte y no toca fondos.
- Canal paralelo: no cambia el regalo individual, las listas, los precios ni el reclamo. Si algo obliga a tocar un flujo existente, frenar y consultar.
- La web no tiene ni muestra datos por persona al exchange. Nada de este handoff puede reducir la privacidad (criterio del 24/11).

## Qué es gratis

Para un exchange con cuenta creada y aprobada por Rodolfo:

1. **Link propio** para difundir. **ABIERTO:** forma de la URL (propuesta: `/de/<slug>`).
2. **Franja de invitación** en la web para quien entra por ese link: nombre y logo del exchange + leyenda. Es la home de siempre; sin colores ni rediseño del exchange (eso es de la versión paga).
3. **En "No tengo bitcoin / quiero comprar"**: el exchange va **primero**, con la leyenda y su link de compra.

Leyenda (base de Rodolfo): **"Fuiste invitado por <Exchange>, plataforma para comprar y vender tus bitcoins."** **ABIERTO:** redacción final (alternativa para la franja: "Te invita <Exchange>, una plataforma de compra-venta").

Reglas de presentación:

- Las otras formas de comprar que ya se recomiendan quedan **debajo, completas y visibles**. No se esconden ni se achican.
- **Al abrir un regalo, la billetera propia sigue siendo la opción principal.**
- La recomendación dura lo que dura el origen de la visita: **una semana** (mismo mecanismo del 24/11). No inventar otro.

## Qué es del plus pago: "Quiero vender"

- Aparecer primero en **"Quiero vender"** es plus pago, tanto para quien entró por el link como para quien recibe un regalo armado por ese link. Con el plus apagado, "Quiero vender" se ve como hoy, sin el exchange.
- Para que funcione con quien recibe, **el código viaja con el regalo**: todo regalo armado por alguien que llegó por el link de un exchange guarda el código de ese exchange (solo el código, ningún dato de la persona). Se guarda siempre, aunque el plus esté apagado, así al activarlo vale también para regalos ya armados.
- Condiciones cuando se muestra a quien recibe:
  - Solo si está en un **país donde ese exchange opera**. Si no, versión normal.
  - Siempre **debajo de la billetera propia**.
  - Leyenda propia, porque a quien recibe no lo invitó el exchange y es un espacio pago. **ABIERTO:** texto (ideas: "<Exchange> acompaña este regalo", o marca de "patrocinado").
- Las otras formas de vender (P2P sin nombrar plataformas, etc.) quedan debajo, completas y visibles.
- **ABIERTO:** cómo se determina el país de quien recibe sin guardar datos (idioma, IP sin registrar, o que lo elija).
- **ABIERTO:** dónde vive el código si los datos del regalo quedan cifrados con la passkey (tiene que poder leerse al abrir el regalo sin exponer nada más).
- **No construir la parte visible del plus ahora.** Sí guardar el código en el regalo desde el día uno.

## Cuenta del exchange y activación

1. El exchange **crea su usuario** con el sistema de cuentas existente, marcado como cuenta de empresa. Es el primer paso de la relación.
2. Carga **nombre, logo, link de compra y países donde opera**. (El link de venta se pide recién con el plus.)
3. Ve una **vista previa** de cómo quedan la franja y el bloque de comprar con su marca.
4. Pide la **activación**. Rodolfo la aprueba desde el admin. Hasta ahí nada es público: ni el link funciona ni el logo se muestra.
5. Aprobado, recibe su link.

- **Lista cerrada:** solo exchanges aprobados por Rodolfo. Un código desconocido o no aprobado se ignora y la web se ve normal.
- Por exchange, en el admin: nombre, slug, logo, links, países donde opera, estado (pendiente / activo / pausado) y plus pago (sí / no).
- El exchange solo se muestra a visitantes de los países donde opera.
- Logo: límite de tamaño y formato, sin metadatos, servido desde nuestro dominio (cero recursos de terceros, por la CSP).
- **ABIERTO (propuesta):** exigir mail del dominio del exchange para la cuenta de empresa, para que nadie se registre en su nombre.
- **ABIERTO:** una sola passkey por cuenta alcanza acá (no hay fondos); el soporte de varias passkeys sigue siendo requisito de la versión paga.

## Pantalla "lo que viene" (vidriera de la versión paga)

En la cuenta del exchange, debajo de lo activo, las funciones pagas a la vista pero apagadas, cada una con una línea de descripción y un botón **"Me interesa"** que avisa a Rodolfo por mail:

- Primero en "Quiero vender" (incluye a quien recibe el regalo).
- Números de su link (visitas, regalos armados, regalos con fondos, clics a su plataforma).
- Envíos masivos, créditos con descuento, página con su marca, tarjetas en lote.

**Sin precios ni fechas en pantalla.** Los tiers se definen después. **No construir estas funciones ahora:** solo la vidriera y el aviso.

## Números

- Se cuentan como **totales por exchange**, con los eventos del 24/11: visitas por su link, regalos armados, regalos con fondos, clics a comprar.
- **Nunca por persona:** sin nombres, mails, montos por regalo ni direcciones.
- Verlos en un panel es de la versión paga. Mientras tanto, Rodolfo los ve en el admin.

## Fuera de alcance

- Todo lo del handoff B2B del 8/11.
- Cobros, tiers y precios.
- Primer exchange previsto: Coincaex (Guatemala, Honduras, El Salvador, Costa Rica). No se muestra a visitantes de Argentina ni de otros países donde no opera.

## Pendiente fuera del código

- Abogado: recomendar exchanges por país frente a la RG 1172/2026, y el espacio pago frente a quien recibe.
- Probar el retiro de Coincaex directo a la dirección de un regalo: mínimo, comisión, demora, on-chain.
- Términos y políticas: aclarar que la recomendación gratis no implica pago, y que el plus sí.
