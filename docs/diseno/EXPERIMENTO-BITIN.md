# Bitín en la aplicación real — 17/12/2026

Rama independiente `experimento/bitin-3d-web`. No publicar mainnet ni modificar fondos, montos, claves, custodia ni validaciones.

- Home 3D, guía 2D. La guía sigue en el recorrido real y se caracteriza por la ocasión del regalo incluso si se eligió otro estilo.
- Admin → Bitín: 21 ubicaciones; cambia visibilidad global y textos de español (vos), con alternativa de nombre de remitente en bienvenida/palabras. Persistencia en Postgres, permisos de admin con passkey, registro de auditoría. No hay controles de ocultación para visitantes. Los demás idiomas conservan sus traducciones. Sin cambios en el paso directo para quien ya tiene billetera.
- Nuevos regalos: Confeti (ilustración existente), Con Bitín (arte automático con la pose, accesorios y motivo de ocasión), Personalizada (imagen propia / IA, según plan existente). Se conserva la representación de las tarjetas históricas mano/elegante/realista. La variante usa los mismos mecanismos de persistencia, recepción, vista previa social y PDF.
- Las caracterizaciones son una primera biblioteca de accesorios ilustrados, no un catálogo final de renders independientes.
- La migración 058 añade únicamente contenido editorial y la opción de estilo. Desplegar primero API de prueba y después web de prueba. No utilizar el deploy mainnet.
- Pruebas: verificar permisos, edición y recarga, retirar guía sin alterar navegación y abrir regalo con cada estilo; comprobar vista social y PDF.
