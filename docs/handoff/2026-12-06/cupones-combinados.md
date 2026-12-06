# Handoff 6/12/2026: cupones combinados (descuento + regalos + listas)

Estado: INTEGRADO (commit 3fe19ca, #203; publicado con 7931dfa el 6/12/2026)

Pedido de Rodolfo, 6/12/2026: **"Tengo que poder dar un descuento, más X cantidad de regalos, más X
cantidad de listas en un solo cupón."** Hoy el cupón guarda una sola unidad (`da_unidad`:
`regalo` o `lista_otras`) con una cantidad, y el admin obliga a elegir entre "Regalos" y "Listas".

Revisado contra `main` en f27db20.

## Decisiones de Rodolfo (6/12/2026)

1. Un cupón puede dar **las tres cosas a la vez**: descuento, N regalos y M listas. Cualquiera de
   las tres puede faltar; al menos una tiene que estar.
2. **Un uso por cuenta, medido por cada tipo de gestión.** Son dos gestiones separadas:
   - **Créditos** (los regalos y las listas, juntos): se acreditan una sola vez por cuenta.
   - **Descuento**: se usa una sola vez por cuenta, en una compra.
   Usar una no gasta la otra. Esto reemplaza el comportamiento actual, donde un cupón con
   descuento y créditos solo acredita los créditos cuando se confirma la compra.
3. **La vigencia (`desde` / `hasta`) vale para todo**: para acreditarse los regalos y listas y para
   comprar con el descuento. Fuera de ese rango no se puede hacer ninguna de las dos.
4. **Las ocasiones se tildan, pueden ser varias**: "Navidad y Reyes", "cumpleaños y casamiento".
   Hoy el cupón admite una sola ocasión (o cualquiera).

## Criterios que puso Claude (Rodolfo no los objetó; confirmar si algo no cierra)

- **Ocasiones:** el conjunto tildado es uno solo por cupón y vale para los regalos y para las
  listas. Varias ocasiones significa "sirve para cualquiera de ellas": un regalo gratis de un cupón
  "Navidad y Reyes" se puede usar en un regalo de Navidad o en uno de Reyes. Sin ninguna tildada,
  sirve para cualquier ocasión (como hoy).
- **Créditos ya acreditados no vencen** (decisión del 21/10/2026, sin cambios). La vigencia limita
  hasta cuándo se pueden acreditar, no hasta cuándo se pueden usar.
- **`max_usos` cuenta personas**, no gestiones: una cuenta ocupa un lugar del cupón la primera vez
  que hace cualquiera de las dos gestiones, y no ocupa otro al hacer la segunda.
- **Un solo paso si la persona compra directo:** si alguien compra con el cupón sin haberse
  acreditado antes los créditos, se le acreditan en ese momento (al crear el pago, no al
  confirmarse). Así nadie pierde los créditos por no haber tocado "Canjear".

## Cambios

### Base (migración nueva, la siguiente a 050)

- `cupones`: reemplazar `da_unidad` + `da_cantidad` por `da_regalos integer` y `da_listas integer`
  (cada una null o entre 1 y 1000). Migrar: `da_unidad = 'regalo'` → `da_regalos = da_cantidad`;
  `'lista_otras'` → `da_listas = da_cantidad`. Rehacer los `check`: al menos una de
  `descuento`, `da_regalos`, `da_listas`; ocasiones solo si hay `da_regalos` o `da_listas`.
- `cupones`: reemplazar `ocasion text` por `ocasiones text[] not null default '{}'` (vacío =
  cualquiera; cada valor del catálogo `COUPON_OCCASIONS`; guardadas ordenadas y sin repetir).
  Migrar `ocasion` no nula a un arreglo de un elemento.
- `movimientos`: los créditos con ocasión pasan a guardar el conjunto. Sugerido: columna
  `ocasiones text[]` (null = cualquiera), siempre en el mismo orden para poder agrupar; migrar
  `ocasion` no nula a un arreglo de un elemento. Si a Code le resulta más simple otra forma de
  guardarlo, vale, mientras se cumpla el comportamiento de abajo.
- `cupon_usos`: columna `tipo text not null check (tipo in ('creditos', 'descuento'))`.
  El índice único pasa a `(cupon, usuario_id, tipo) where estado <> 'liberado'`.
- Migrar los usos que ya existen, para que nadie reciba dos veces lo mismo:
  - Uso sin `producto` → `tipo = 'creditos'`.
  - Uso con `producto` → `tipo = 'descuento'`. Si además ese cupón daba créditos y el uso está
    `usado`, insertar también una fila `creditos` `usado` (ya se acreditaron con el pago).
  - Uso `reservado` con `producto` en un cupón con créditos (pago en curso): no insertar la fila
    `creditos`; ver el respaldo en `confirmCouponUse`.

### API (`apps/api/src/coupons.ts`, `payments.ts`, `share.ts`)

- `Coupon`: `da_regalos`, `da_listas` en lugar de `da_unidad`, `da_cantidad`.
- `usableCoupon(tx, code, accountId, tipo)`: el control de "ya lo usó" es por `tipo`. El control de
  `max_usos` cuenta cuentas distintas con algún uso vigente (`usado` o reserva vigente), y no se
  aplica a una cuenta que ya ocupa un lugar por la otra gestión.
- `grantCouponCredits`: hasta dos movimientos de `otorgamiento` (unidad `regalo` y unidad
  `lista_otras`), los dos con las ocasiones del cupón.
- `credits.ts` (`balance`, `giftsByOccasion`, `listsByOccasion`, y el consumo al depositarse un
  regalo o crearse una lista): el saldo se agrupa por conjunto de ocasiones. Un regalo o lista de
  la ocasión X consume de un grupo cuyo conjunto incluya X; si hay más de uno, primero el de menos
  ocasiones (el más restringido). El movimiento de consumo se anota con el mismo conjunto del
  grupo, para que ese saldo baje. El orden general no cambia (21/10): plan vigente → créditos de
  cupón que sirvan para la ocasión → bienvenida → pagos.
- `POST /api/cuenta/cupon` (canjear): deja de rechazar los cupones con descuento
  (`cupon_es_de_compra`). Si el cupón trae créditos y la cuenta no los tomó, registra el uso
  `creditos` y acredita. Si el cupón no trae créditos, sigue el error que corresponda.
- `createPayment` con cupón: registra el uso `descuento` (reservado, o `usado` con 100 %). Si el
  cupón trae créditos y la cuenta no tiene uso `creditos`, lo registra `usado` y acredita ahí mismo.
- `confirmCouponUse`: confirma el uso `descuento`. Ya no acredita créditos, salvo respaldo: si el
  cupón trae créditos y la cuenta no tiene uso `creditos` (pagos creados antes de este cambio), lo
  registra y acredita.
- `POST /api/cuenta/cupon/ver` y `couponView`: `da` pasa a
  `{ regalos: number | null, listas: number | null, ocasiones: string[] }` y se agrega
  `quedan: { creditos: boolean, descuento: boolean }` para esa cuenta. Si no le queda nada,
  `cupon_usado` como hoy.
- Admin (`termsOf`, `insertCoupon`, listado de lotes): aceptar `da: { regalos, listas, ocasiones }`.
  Como la API se publica antes que la web, aceptar también la forma vieja
  `da: { unidad, cantidad, ocasion }` hasta que la web nueva esté publicada.
- `share.ts` `couponPreviewText`: hasta tres partes. Con tres, coma entre las dos primeras y la
  conjunción antes de la última ("21 % de descuento en los packs, 5 regalos gratis y 1 lista
  gratis"), en los 4 idiomas.
- Estadísticas del admin que cuenten usos: revisar que un cupón combinado no figure con el doble de
  usos (contar personas, o mostrar créditos y descuento por separado).

### Web

- **Admin (`apps/web/src/admin/CuponesPage.tsx`):** en "Qué regala", sacar el selector
  Regalos / Listas y poner dos contadores independientes, "Regalos" y "Listas", cada uno de 0 a 100.
  El interruptor de créditos queda prendido si alguno es mayor que 0. Cambiar la ayuda: hoy dice
  "Si el cupón también tiene descuento, se suman cuando se confirma la compra"; pasa a "Se suman
  como créditos al canjear el cupón y no vencen. El descuento se usa aparte, una vez, al comprar."
- **Admin, "Para qué ocasión":** los chips pasan a ser de selección múltiple. "Cualquiera" queda
  marcado cuando no hay ninguna tildada y, al tocarlo, destilda todas.
- **Ocasiones en los textos:** donde hoy dice "5 regalos gratis para Navidad", con varias dice
  "para Navidad o Reyes" (con tres o más: "para Navidad, Reyes o cumpleaños"), en los 4 idiomas y
  en `tu`. Lo mismo en «Mi plan», donde se muestran los créditos por ocasión, y en
  `admin/AdminCobro.tsx`.
- **Descripciones y ticket** (mismas funciones en `CuponesPage.tsx`, `invitacion.tsx`,
  `cuponImagen.ts`): mostrar regalos y listas cuando están los dos. En el ticket, el valor grande
  sigue siendo el descuento (o los regalos si no hay descuento) y lo demás va como extra:
  "+5 regalos · +1 lista". `claseTipo`: sigue `t-combo` cuando hay descuento y créditos; con
  regalos y listas sin descuento, usar `t-regalo`.
- **Página de invitación (`invitacion.tsx`):** el botón "Canjear" aparece siempre que el cupón
  traiga créditos y a la cuenta le queden por tomar, tenga o no descuento. El link a `/precios`
  sigue para el descuento. Después de canjear un cupón que también tiene descuento, avisar que el
  descuento queda disponible para una compra hasta la fecha de vencimiento (o sin fecha, si no
  vence).
- **«Mi plan» y compra (`panel/MyPlan.tsx`, `comprar.tsx`):** usar `quedan` para mostrar qué parte
  del cupón le queda a la cuenta. Un cupón con los créditos ya tomados tiene que poder cargarse
  igual en la compra para usar el descuento.
- **Textos:** todo lo nuevo en `es`, `tu`, `en`, `pt`, `it`. Revisar "cupon_usado": con dos
  gestiones conviene distinguir "ya canjeaste los regalos de este cupón" de "ya usaste el
  descuento de este cupón".

### Pruebas

- `apps/api/test/app.test.ts`: cupón con las tres cosas; canjear créditos y después comprar con
  descuento; comprar directo y recibir los créditos al crear el pago; segunda vez de cada gestión
  rechazada; fuera de vigencia rechazadas las dos; `max_usos = 1` con dos cuentas; migración de un
  cupón viejo de regalos y de uno viejo de listas; cupón "Navidad y Reyes": el crédito se consume
  con un regalo de Navidad y con uno de Reyes, y no con uno de cumpleaños; migración de un cupón y
  de créditos viejos con una sola ocasión.
- `apps/e2e/simulado.ts`: el insert de `E2EINVITA` usa las columnas viejas.
- `docs/analisis/2026-11-08-plan-b2b.md` nombra `cupones.da_cantidad`: actualizar la referencia.

## Para el tablero de QA (cuando se publique)

Recorrido r13 (precios y cupones): crear en el admin un cupón con descuento, regalos y listas;
canjearlo y ver los regalos y la lista en «Mi plan»; comprar un pack con el mismo código y ver el
descuento; intentar repetir cada cosa y ver el aviso que corresponde. Crear un cupón de regalos para
Navidad y Reyes y ver que el regalo gratis se aplica en un regalo de cada una de esas ocasiones.

## Notas de la integración (6/12/2026)

- Migración `053_cupones_combinados.sql` (la 051 y la 052 quedan para el PR de aj-015/aj-016).
- `movimientos.ocasion` guarda el conjunto como texto ordenado y separado por comas
  («navidad,reyes»). Una sola ocasión se escribe igual que antes, así que los créditos viejos no
  se migran. El saldo por ocasión (`porOcasion`) usa esa misma clave; la web la dice «Navidad o
  Reyes».
- Hoy crear una lista no consume créditos (solo los regalos, al primer depósito): no se agregó
  consumo de listas. Las listas por ocasión se acreditan y se muestran en «Mi plan».
- Errores nuevos: `cupon_creditos_usados` y `cupon_descuento_usado` (con textos en los 4 idiomas;
  con tú no cambian). `cupon_usado` queda para «no le queda nada de este cupón».
- Al canjear un cupón que también tiene descuento, el código sigue guardado en el navegador para
  la compra, y «Mi plan» y la página del cupón avisan hasta cuándo vale el descuento.
- La compra con un cupón que todavía tiene créditos sin tomar avisa que se suman con la compra.
- Las pruebas están en `apps/api/test/accounts.test.ts` («cupones combinados») y en
  `share-web.test.ts` (vista previa con tres partes).

