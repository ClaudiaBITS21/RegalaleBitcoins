Estado: INTEGRADO (punto 2 en 58a56b1, #233; punto 1 en f1a7c0f, #234; cupón del influencer con pack Node y edición de cupones pedidos por la responsable el 14/12, en el PR «Cupón del influencer y editar cupones»). ABIERTOS respondidos por la responsable el 14/12/2026 («Ok a las dos»): 30 días por defecto; solo el cupón de audiencia, con casilla «Crear también el del conductor» apagada.

# Handoff 14/12/2026: botón «Cupón para un medio» y arreglo visual de «Conector In House»

Pedidos de Rodolfo del 14/12/2026. Revisado contra `main` en 860dd27. Destino en el repo: `docs/handoff/2026-12-14/cupon-para-un-medio-y-conector.md`. Son dos cambios en el admin, sin relación de código entre sí: se pueden integrar en PR separados. El punto 2 no tiene nada abierto y puede salir primero.

## 1. Botón «Cupón para un medio» (`apps/web/src/admin/CuponesPage.tsx`)

### Problema

Armar el cupón de un medio a mano hoy son dos pantallas y tres confirmaciones con passkey: «Nuevo cupón» (código, qué da, vigencia, usos), después el botón «Logo» del cupón ya creado (logo, y aparte nombre y link de quien lo promueve), y después «Compartir» para el link corto. El link de la propuesta (`/medios/CODIGO`) no aparece en ningún lado del admin: hay que escribirlo a mano. Rodolfo no encontró el camino («no veo cómo armo lo del medio que quiera su propio cupón y link») y quiere poder hacerlo con un clic, sin depender de In House.

### Decisiones

1. En `/cupones`, al lado de «Nuevo cupón», un botón **«Cupón para un medio»**. Abre una sola hoja.
2. Campos, en este orden:
   - **Nombre del medio** (obligatorio, hasta 60): es el `socio` del cupón y se copia a la nota interna.
   - **Código**: se propone a partir del nombre (mayúsculas, solo letras y números, 4 a 20, sin acentos) y se puede corregir. Tiene que cumplir el formato de `mediaCode` en `medios.tsx`, porque es el que va en `/medios/CODIGO`. Si ya existe, avisar antes de confirmar.
   - **Logo** (opcional): el mismo preparado de `LogoHoja` (`prepareLogo`, quitar fondo, vista previa de la imagen del link).
   - **Link a su sitio** (opcional, solo https).
   - **Idioma** de los links: los mismos cinco del selector de la página.
   - **Qué da, vigencia y usos**: ya cargados con la oferta estándar (ver «Oferta estándar») y editables para ese caso, con los mismos controles de «Nuevo cupón».
3. **Una sola confirmación con passkey** crea el cupón, guarda logo, nombre y link, y sube la imagen del link. Si conviene un endpoint nuevo que lo haga en una transacción, mejor: que no pueda quedar un cupón creado sin su nombre porque falló el segundo paso. Queda en `registro_admin` como hoy.
4. Es un cupón común, abierto («Cualquiera»), con `origen = 'admin'`. No pasa por los topes del conector.
5. **Pantalla de resultado**, con dos links y un botón de copiar cada uno:
   - «Para mandarle al medio»: `regalalebitcoin.com/medios/CODIGO` (la propuesta).
   - «Para su audiencia»: el link corto `regalalebitcoin.com/c/<corto>` en el idioma elegido.
   Y un acceso para abrir la propuesta en otra pestaña.
6. En cada cupón que tenga `socio`, sumar a sus acciones **«Propuesta»**, que copia el link `/medios/CODIGO`. Vale para los ya creados y para los que crea el conector.
7. Filtro **«Medios»** en la lista de cupones: los que tienen `socio`.

### Oferta estándar

Hoy está fija en `apps/web/src/medios.tsx` (`ESTANDAR`): 1 Lista, 50 cuentas, hasta el 6/1/2027. Esa fecha vence en tres semanas: después, la página de propuesta sin cupón y cualquier formulario que la use mostrarían una vigencia vencida.

- Pasar la vigencia a **días desde la creación** y dejar la oferta estándar (qué da, usos, días) editable desde el admin, en la misma página de cupones. `medios.tsx` y la hoja nueva leen de ahí.

### ABIERTO (consultar con Rodolfo antes de implementar)

- **Días de vigencia por defecto.** Propuesta: 30.
- **Podcasts y canales.** In House les arma dos cupones a cada uno (audiencia y conductor). ¿La hoja crea los dos de una vez, o solo el de audiencia? Propuesta: solo el de audiencia, con una casilla «Crear también el del conductor» (nominal o de pocos usos) apagada por defecto.

### Cómo se prueba

- Crear un cupón de medio con logo: una sola confirmación; el cupón aparece con «Logo ✓», nombre y link; los dos links del resultado abren lo que dicen.
- `/medios/CODIGO` muestra los datos reales del cupón y su link corto, no `/invitacion/CODIGO`.
- Entrar por el link corto muestra la franja «Te invita {medio}…».
- Código repetido o con formato inválido: avisa y no crea nada.
- Sumar las comprobaciones al tablero de QA, recorrido r16 (admin).

## 2. «Conector In House» se ve roto (`apps/web/src/admin/AdminConector.tsx`, `styles.css`)

### Problema

Captura de Rodolfo del 14/12 en `regalalebitcoin.com/admin#conector`: «Se ve muy feo y burda esa sección». Causa en el código:

- El formulario usa `class="admin-form"` y las casillas `class="admin-check"`, y ninguna de las dos tiene estilos propios: `.admin-check` solo está definida dentro de `.admin-ajuste` (`styles.css`), y `.admin-form` no existe.
- Las casillas están dentro de `fieldset.campo`, así que heredan `.campo input`: quedan enormes, a todo el ancho, con el nombre del plan caído debajo.
- Los siete topes numéricos van uno por renglón a todo el ancho, para valores de una a tres cifras.
- «Revocar» es un botón grande dentro de una celda de tabla.

### Qué hacer

1. **Topes en grilla.** Campos numéricos angostos: 3 o 4 por fila en compu, 2 en celular. Dos grupos con subtítulo: «Qué puede dar un cupón» (descuento máximo, Regalos, Listas, vigencia) y «Cuántos» (cupones por día, usos con 100 %, usos con menos de 100 %). La ayuda de cada campo, chica y debajo, como ahora.
2. **Planes como chips.** Satoshi, Node, Hodler y Genesis en una fila con `cupones-chip` y `aria-pressed`, igual que en «Nuevo cupón». Sin casillas.
3. **Resumen arriba.** La URL del conector en un renglón con botón «Copiar», y «Hoy se crearon N de {porDia}» a la vista. El párrafo explicativo queda, más corto, debajo.
4. **Conexiones.** «Revocar» como acción chica de fila (estilo `cupones-accion`), fechas sin segundos, y que la tabla no desborde en celular.
5. **Salto al bloque.** `/admin/conector` lleva a `/admin#conector`: que el salto deje el título del bloque a la vista (hoy cae a mitad de la sección).
6. Revisar que ninguna otra sección del admin use `admin-form` o `admin-check` fuera de `.admin-ajuste` con el mismo problema.

Sin cambios en el servidor ni en los topes. Modo claro y oscuro, y vista en teléfono, como el resto del admin.

### Cómo se prueba

- La sección entra en una pantalla de compu sin scroll largo; en celular, dos columnas.
- Cambiar un tope y un plan, guardar con passkey, recargar: quedan guardados.
- «Revocar» sigue funcionando.

## Estado del conector al 14/12/2026

Rodolfo lo agregó hoy en su Claude como conector personalizado (`https://regalalebitcoin.com/api/mcp`, OAuth con registro automático) y la conexión quedó autorizada (claudia@rodo.es, cliente Claude, 0 cupones). El conector no carga logo ni nombre del medio: eso sigue siendo del admin, y es parte de por qué hace falta el punto 1.
