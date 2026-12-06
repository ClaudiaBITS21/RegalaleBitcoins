# Handoff 6/12/2026: conector MCP de cupones para In House

Estado: INTEGRADO (commit 908015d). ABIERTOS respondidos por Rodolfo el 6/12/2026 («Ok a las 3»): sin Genesis, usos 3 con 100 % y 500 con menos, 21 por día configurable.

**Depende de** `docs/handoff/2026-12-06/cupones-combinados.md` (rama `cowork/cupones-combinados`):
integrar ese primero. Este conector usa el formato nuevo del cupón (descuento + regalos + listas +
varias ocasiones).

## Qué es

Rodolfo tiene una plataforma de comunicación, **In House**, que es una página de claude.ai. Desde
ahí les propone a medios, podcasts y canales que ayuden a difundir, y a cada uno le da cupones.
Pedido de Rodolfo (6/12/2026): que In House pueda **crear esos cupones en Regalale Bitcoin sola**,
y que las condiciones de cada cupón se definan del lado de In House, caso por caso.

In House no llama a nuestra API directo: usa un **conector MCP** que cada administrador agrega en
su cuenta de Claude. El mismo conector se va a usar desde conversaciones con Claude.

## Decisiones de Rodolfo (6/12/2026)

1. El conector es **solo de cupones**. No da acceso al resto del admin (cuentas, precios, cobro,
   admins, arrepentimientos, exchanges).
2. Las **condiciones de cada cupón las manda In House** (descuento, productos, extras, ocasiones,
   vigencia, usos, código). Las condiciones estándar iniciales viven en In House.
3. Los **topes viven de nuestro lado** y los cambia un admin desde el panel, no desde el conector.
4. Los cupones de esta vía son **de descuento** y, como mucho, suman algún regalo y/o alguna lista.
5. Tope de cupones creados por día: **21 de entrada, 50 como alternativa**, configurable.

## Lo que respondió In House (datos del cliente)

- Remoto por URL (HTTPS). Transporte: **Streamable HTTP**.
- Autenticación: **OAuth por persona**. Claude soporta registro dinámico de clientes y su
  identidad publicada. Callback: `https://claude.ai/api/mcp/auth_callback`.
- **Sin llave fija en un encabezado** (sería una llave compartida entre los dos administradores).
- Las llamadas salen de la infraestructura de Anthropic, sin IP fija: **no armar la seguridad
  sobre una lista de IP**. In House no guarda llaves; el token lo guarda Claude en la cuenta de
  cada administrador.
- **No manda mails ni datos de contacto.** Al conector le llega: código, qué da, tope de usos,
  vigencia, nombre del medio (como nota) y variante de idioma. Por lo tanto estos cupones **no
  son nominales**: son códigos abiertos con tope de usos.
- De vuelta necesita: código, link del cupón en la variante pedida, estado, usos y tope,
  vigencia, y si ya tiene logo. La imagen es opcional y queda para una segunda etapa (tendría que
  ir como contenido de imagen de MCP, PNG de menos de 100 KB; una URL no le sirve).
- Sin avisos automáticos: consulta los usos al abrir el panel. **Solo totales.**
- Volumen (estimación de In House): hoy 34 contactos, de los cuales 17 son podcasts o canales con
  2 cupones cada uno ("audiencia" y "conductor"): 34 cupones de arranque. Hasta unos 100 medios en
  los próximos meses, y como mucho unos 20 cupones por día.

Antes de implementar, revisar la documentación vigente de conectores remotos de Claude y la
especificación de autorización de MCP: lo de arriba es lo que informó In House, no lo verificamos.

## Diseño

### Autorización (OAuth 2.1 en la API)

- La API pasa a ser servidor de autorización y recurso protegido para el conector: metadatos del
  recurso y del servidor de autorización en `.well-known`, registro dinámico de clientes, código de
  autorización con **PKCE (S256) obligatorio**, y tokens de acceso cortos con token de renovación.
- **Quién puede autorizar:** solo una cuenta admin (`isAdmin`) con **sesión de passkey**
  (`viaPasskey`), igual que hoy para crear cupones. La pantalla de consentimiento vive en la web y
  dice qué se autoriza: "crear, consultar y pausar cupones, dentro de los topes".
- **Alcance único:** `cupones`. El token no sirve en ninguna ruta `/api/admin/*` ni `/api/cuenta/*`;
  solo en el endpoint MCP.
- **Redirecciones permitidas:** lista fija, de entrada solo
  `https://claude.ai/api/mcp/auth_callback`. Un cliente que se registre con otra redirección se
  rechaza. Con registro dinámico abierto, esta lista y el login de admin son la barrera.
- Tokens opacos, al azar con `crypto.getRandomValues`, guardados con hash. Sin dependencias
  criptográficas nuevas (PKCE con SHA-256 de WebCrypto). Sin JWT.
- En el panel de admin: lista de **conexiones autorizadas** (quién, cuándo, último uso) con botón
  para revocar. Autorizar y revocar quedan en `registro_admin`.
- Si una cuenta deja de ser admin, sus tokens dejan de valer en el acto (se controla en cada
  llamada, no solo al emitir).

### Endpoint MCP

- `POST /mcp` en la misma API (Cloud Run), Streamable HTTP, sin estado de sesión. Sin token válido
  responde 401 con el encabezado que apunta a los metadatos del recurso.
- Dependencias: se puede usar el SDK oficial de MCP o implementar a mano lo mínimo (`initialize`,
  `tools/list`, `tools/call`). Si se suma el SDK, respetar las reglas de `pnpm-workspace.yaml`
  (`minimumReleaseAge`, sin scripts de instalación) y versión exacta.
- Límite de pedidos por token (las consultas de usos llegan de a una por cupón al abrir el panel:
  unas 100 seguidas tienen que pasar).

### Herramientas

Nombres y campos en castellano, como el resto de la API.

1. **`cupones_topes`** (lectura): los topes vigentes y cuántos cupones se crearon hoy por esta
   vía, para que In House los muestre y valide antes de pedir.
2. **`cupon_crear`**: `codigo` (`^[A-Z0-9]{4,20}$`, lo elige In House), `descuento` (1 a 100 o
   null), `productos`, `regalos`, `listas`, `ocasiones`, `desde`, `hasta`, `maxUsos`, `nota`
   (nombre del medio, hasta 300 caracteres), `variante`. Sin campo de mail. Devuelve lo mismo que
   `cupon_ver`. Código repetido: error `cupon_existente`. Fuera de tope: error que dice **qué
   tope** se pasó y cuál es el valor permitido.
3. **`cupon_ver`**: por `codigo` y `variante`. Devuelve código, link, qué da, estado (activo,
   pausado, vencido, agotado, todavía no empezó), usos confirmados, tope de usos, vigencia y si
   tiene logo. **Solo totales**: nada de quién lo usó.
4. **`cupones_listar`** (lectura): los cupones creados por el conector, con los mismos datos, para
   no hacer 100 llamadas al abrir el panel. In House puede seguir consultando de a uno.
5. **`cupon_pausar`** / reactivar: solo cupones creados por el conector.

El conector **solo ve y toca cupones creados por el conector** (marca nueva en `cupones`, por
ejemplo `origen = 'conector'`). Los cupones hechos a mano en el admin no aparecen ni se pueden
pausar desde ahí. En el admin, los del conector se ven como cualquier otro, con una etiqueta
"In House".

Cada creación y cada pausa queda en `registro_admin` con el mail del admin que autorizó la
conexión y la marca de que fue por el conector.

### Variante de idioma

Identificadores exactos (los mismos de `IdiomaCupon` en `apps/web/src/admin/CuponesPage.tsx`):

| Variante | Identificador | Link |
| --- | --- | --- |
| Castellano con vos | `es-vos` | `https://regalalebitcoin.com/c/<corto>` |
| Castellano con tú | `es-tu` | `…/c/<corto>?l=es-tu` |
| Inglés | `en` | `…/c/<corto>?l=en` |
| Portugués | `pt` | `…/c/<corto>?l=pt` |
| Italiano | `it` | `…/c/<corto>?l=it` |

El link es siempre con `regalalebitcoin.com`. La variante no se guarda en el cupón: solo define
el link que se devuelve (mover `linkCorto` a un lugar que la API pueda usar).

### Topes (configurables en el admin, tabla `ajustes`)

| Tope | Valor inicial |
| --- | --- |
| Descuento | hasta 100 % |
| Productos donde puede valer el descuento | **ABIERTO** (ver abajo) |
| Regalos extra por persona | hasta 3 |
| Listas extra por persona | hasta 1 |
| Vigencia | hasta 90 días desde `desde` (y `hasta` es obligatorio) |
| Cupones creados por día (día de Buenos Aires) | 21 |
| Usos por cupón | **ABIERTO** (ver abajo) |

Los topes se controlan en el servidor en cada `cupon_crear`. Un cupón del conector tiene que tener
descuento (decisión 4): no se aceptan cupones de solo regalos o solo listas por esta vía.

## ABIERTO (no implementar sin la respuesta de Rodolfo)

1. **Qué productos entran.** Hoy el descuento puede valer en `pack10`, `pack10_lista`, `anual` y
   `fundador`. Propuesta de Claude: dejar afuera `fundador` (Genesis), que tiene cupo limitado y un
   cupón al 100 % lo consume. Además, un cupón del conector tendría que nombrar siempre sus
   productos (no "todos").
2. **Tope de usos por cupón.** Rodolfo y Claude habían hablado de 10, pensando en cupones para la
   persona del medio. Con lo que respondió In House hay dos tipos: "conductor" (pocos usos) y
   "audiencia" (muchos). Propuesta de Claude: el tope depende del descuento. Con 100 %, hasta 3
   usos; con menos de 100 %, hasta 500. Sin esto, un cupón de audiencia al 100 % regala packs sin
   límite.
3. **Carga inicial.** Son 34 cupones de arranque y el tope diario inicial es 21: o se sube a 50
   desde el primer día, o la carga se hace en dos días.

## Pruebas

- Flujo completo de autorización con PKCE; rechazo sin PKCE, con redirección fuera de la lista, con
  cuenta que no es admin y con sesión sin passkey.
- Un token del conector no entra a `/api/admin/*` ni a `/api/cuenta/*`.
- Token de alguien que dejó de ser admin, y token revocado: rechazados.
- Cada tope: se rechaza al pasarlo y el error nombra el tope.
- El conector no ve ni pausa cupones creados a mano.
- `cupon_ver` no devuelve cuentas ni mails.
- Los cinco identificadores de variante dan el link correcto.

## Para el tablero de QA (cuando se publique)

Recorrido r16 (admin): agregar el conector en Claude con una cuenta admin y ver la pantalla de
consentimiento; crear un cupón desde In House y verlo en el admin con la etiqueta; pedir uno fuera
de tope y ver el aviso; revocar la conexión en el admin y ver que In House deja de poder crear.
