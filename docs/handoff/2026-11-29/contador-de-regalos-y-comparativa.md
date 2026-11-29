# Handoff 29/11/2026 (FINAL): contador "regalos realizados, medidos en sats" + comparativa

Estado: INTEGRADO EN PARTE (commit 1a40775, PR #164).
- Hecho: contador del lado del servidor (`apps/api/src/contador.ts`, migración 044): suma depósitos a
  regalos y aportes en bitcoin al verlos en la red, transferencias recibidas al precio del día con tope
  de USD 250, carga inicial de todo lo anterior, marca de «ya contado», nunca resta; `GET
  /api/contador` da solo el hito (piso 1,05 millones); tarjeta en el admin con el total y el desglose.
  Tabla comparativa: las tres celdas de «Vouchers LN» a parcial y relevamiento de noviembre de 2026.
- Lugar (decisión de la responsable, 29/11): en «¿Por qué Bitcoin?», antes del «¿Regalamos?» final,
  con «¿Cómo lo calculamos?» desplegable debajo. Aparece solo al cruzar el piso.
- Número entero, sin «millones» (decisión de la responsable, 29/11): «Más de 1.050.000 sats».
- Pendiente por ABIERTO: el paso a «más de 1 bitcoin».
- Para consultar: las transferencias en monedas sin precio (BRL, COP, EUR, otras) quedan sin contar
  hasta tener fuente de precio; hoy solo hay USD y ARS. Un regalo o aporte se vuelve a mirar en la
  cadena durante 30 días: un pago que llegue después no suma.
- No implementado (punto 3, sin decidir): `llms.txt` y guías por billetera.

Versión única y definitiva del chat del 29/11/2026. **Reemplaza** al handoff del mismo día y a sus anexos 1 a 4 (quedaron en la carpeta marcados como REEMPLAZADO). Todo lo que sigue está decidido por Rodolfo salvo lo marcado **ABIERTO**.

## 1. Contador público

### Qué es
Un total general del valor regalado a través de la web, medido en sats y mostrado por hitos. Criterio de Rodolfo: **se cuenta la intención de regalar**. El regalo se cuenta cuando se hace; lo que pase después no cambia el número.

### Qué suma
1. **Depósitos a regalos**, cuando el servidor los ve en la red (confirmados + mempool, como hoy `stats.confirmedFunded + stats.mempoolFunded` en `apps/api/src/admin.ts`).
2. **Aportes en bitcoin a listas**, cuando llegan a la dirección del aporte, incluidas las listas con billetera propia.
3. **Transferencias en pesos u otra moneda a listas**, convertidas a sats al precio del día:
   - Se cuentan **cuando quien armó la lista marca la transferencia como recibida** (`estado = 'recibida'`), no cuando el invitado la anuncia.
   - Cada transferencia suma al contador **como máximo el equivalente a USD 250**. Las transferencias siguen sin tope en el producto; el tope es solo para lo que entra al contador.

### Qué no suma
- Tandas: ni al declararse ni al anularse. No tocan el contador.
- Sats "prometidos" en un aporte.
- Pagos de packs, planes y listas (costo por servicio).
- Testnet.

### El contador nunca baja
- Regalos recuperados por quien regaló: **no se restan**.
- Regalos nunca abiertos o perdidos: siguen contando.
- No queda ninguna resta.

### Privacidad (reglas)
- **Un total único** por red. No se guarda de qué cuenta, regalo, lista ni campaña vino cada suma.
- Para no contar dos veces: marca "ya contado" en el regalo, aporte o transferencia. Es un dato del depósito, no de la persona.
- Se incrementa en el momento en que el servidor ve el hecho. No debe depender de releer los regalos más adelante: tiene que seguir funcionando cuando la data quede cifrada con la passkey (decisión del 7/11).
- **La API pública devuelve solo el hito**, nunca el total exacto.
- **Regla 5 de `docs/operacion.md` intacta:** el equivalente en sats de una transferencia en pesos se usa solo para el total general. No se guarda como promesa ni se le muestra al invitado ni al dueño de la lista.

### Corre desde siempre (carga inicial, hacer antes de cifrar)
- Recorrer **todos** los regalos y aportes de mainnet una vez (el admin hoy mira solo los últimos 300, `CHAIN_SAMPLE`).
- Sumar las transferencias ya recibidas, al precio del día en que se recibieron (si no hay precio histórico, al del día de la carga), con el tope de USD 250.
- Referencia al 29/11/2026, tarjeta del admin "Recibido en regalos": **409.638 sats**; "Todavía en regalos": 152.624 sats. No incluye listas.

### Hitos y piso
- Serie sobre el 21 (1-2-5), en sats: 210 mil · 420 mil · 1,05 millones · 2,1 millones · 4,2 millones · 10,5 millones · 21 millones · 42 millones · 105 millones · …
- **Piso de publicación: 1,05 millones.** Hasta cruzarlo no aparece en la web; el total se ve solo en el admin. Al superarlo aparece solo, sin deploy.
- Sin fecha ni "actualizado hace…". Sin equivalente en dólares.

### Texto
> **Más de 1,05 millones de sats**
> regalos realizados, medidos en sats

- **ABIERTO (redacción):** "sats" queda dos veces; alternativa: número solo arriba ("Más de 1,05 millones") y la leyenda abajo. Lo define Rodolfo al verlo maquetado.
- **ABIERTO:** pasar a "Más de 1 bitcoin" desde 100 millones.
- i18n: es-AR, en, pt, it.

### Ubicación
Rodolfo: "lo pondremos en algún lado", con **relevancia de nivel 3** respecto de los otros elementos: dato de apoyo, por debajo del titular y de las secciones principales. **ABIERTO:** lugar exacto; solo hace falta al cruzar el piso.

### Admin
Tarjeta con el total exacto del contador y su desglose en tres números generales: regalos / aportes en bitcoin / transferencias.

### Explicación pública de cómo se cuenta
Pedido de Rodolfo: aclarar cómo se arma el conteo, de dónde sale el dato y por qué no sabemos de quién. Mencionó "términos y condiciones, o algo de eso". Propuesta: sección corta en la política de privacidad + link "¿Cómo lo calculamos?" junto al contador. **ABIERTO:** lugar definitivo.

Borrador (es-AR):

> **Cómo contamos los regalos realizados**
>
> El número que ves es un total general. No guardamos quién regaló cada parte ni a quién.
>
> - **Regalos y aportes en bitcoin:** los sumamos cuando el pago aparece en la red de Bitcoin, que es pública.
> - **Aportes en pesos u otra moneda a una lista:** esa plata no pasa por nosotros. Cuando quien armó la lista confirma que la recibió, calculamos cuántos sats eran ese día y sumamos ese valor.
> - **Contamos el regalo cuando se hace.** Si después se abre, se guarda o lo recupera quien lo regaló, el número no cambia.
> - **Lo mostramos en rangos** ("más de…") para que nadie pueda deducir el monto de un regalo.
> - **No incluye** lo que se paga por usar el servicio.

## 2. Tabla comparativa (columna "Vouchers LN")

Prototipo actualizado: https://claude.ai/artifact/8HjSMewXVp8xBZzWSMrZPa
Tres celdas de "Vouchers LN" pasan a **parcial**, porque hay servicios Lightning que lo ofrecen en parte:
- Mensaje personal: no → parcial.
- Guía para el que no sabe: no → parcial.
- Lo podés cancelar: sí → parcial (algunos solo dejan recuperar al vencer).
Pie: "Relevamiento propio… noviembre de 2026". No se nombra ningún servicio.

## 3. Sin decidir (no implementar)
- `llms.txt` en la raíz.
- Guías por billetera (una página por billetera, empezando por BlueWallet).

## 4. Descartado
- API pública para crear regalos (el regalo se crea en el navegador; rompería la regla 1 de `docs/operacion.md`).
- Link de reclamo de un solo uso (ya están las 4 palabras).
- "Monto mínimo sugerido" en la web.
