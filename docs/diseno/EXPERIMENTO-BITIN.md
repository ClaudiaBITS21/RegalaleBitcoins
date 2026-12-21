# Bitín en la aplicación real — 17/12/2026

**Publicado en mainnet el 21/12/2026** (PR #257, commit f94fa2d) por decisión de Rodolfo, después de probarlo de punta a punta (tests, `simulado.ts` y `bitin.ts` con la migración 058). Se publicó primero la API y después la web. Sigue valiendo: no modificar fondos, montos, claves, custodia ni validaciones.

Nació en la rama `experimento/bitin-3d-web`.

- Home 3D, guía 2D. La guía sigue en el recorrido real y se caracteriza por la ocasión del regalo incluso si se eligió otro estilo.
- Admin → Bitín: 21 ubicaciones; cambia visibilidad global y textos de español (vos), con alternativa de nombre de remitente en bienvenida/palabras. Persistencia en Postgres, permisos de admin con passkey, registro de auditoría. No hay controles de ocultación para visitantes. Los demás idiomas conservan sus traducciones. Sin cambios en el paso directo para quien ya tiene billetera.
- Nuevos regalos: Confeti (ilustración existente), Con Bitín (arte automático con la pose, accesorios y motivo de ocasión), Personalizada (imagen propia / IA, según plan existente). Se conserva la representación de las tarjetas históricas mano/elegante/realista. La variante usa los mismos mecanismos de persistencia, recepción, vista previa social y PDF.
- Las caracterizaciones son una primera biblioteca de accesorios ilustrados, no un catálogo final de renders independientes.
- La migración 058 añade únicamente contenido editorial y la opción de estilo. Desplegar primero API de prueba y después web de prueba. No utilizar el deploy mainnet.
- Pruebas: verificar permisos, edición y recarga, retirar guía sin alterar navegación y abrir regalo con cada estilo; comprobar vista social y PDF.

## Canal de vista previa «bitin» (17/12/2026)

Decisión de Rodolfo: no se crea un proyecto nuevo de Firebase; se usa un canal de vista previa del
sitio `regalalebitcoins`. Lo publica el workflow «Vista previa Bitín»
(`.github/workflows/preview-bitin.yml`) con cada push a esta rama; nunca toca la versión en vivo.

- Un canal de vista previa no aísla el backend. Por eso se publica con la configuración de signet
  (`scripts/config-canal-bitin.mjs`): web compilada con `pnpm build` (sin mainnet) y `/api/**` hacia
  `regalalebitcoins-api` (signet, base `regalale`). El script corta si algo apunta a mainnet.
- La API de pruebas sigue en la versión del 13/10/2026: hasta actualizarla con esta rama (migración
  058 incluida) no andan Admin → Bitín, el estilo «Con Bitín» ni lo que la API sumó desde entonces.
  Para cuentas y passkeys, además, hay que agregar la URL del canal a `ALLOWED_ORIGINS` de ese servicio.
