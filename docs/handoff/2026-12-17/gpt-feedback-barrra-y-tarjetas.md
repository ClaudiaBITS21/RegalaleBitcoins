# Feedback de Rodolfo: barra de revisión, tarjetas y home estacional (17/12/2026)

Estado: PENDIENTE

Alcance: solo rama `experimento/bitin-3d-web` y canal de vista previa Signet. No tocar Mainnet, flujos de fondos, custodia, código de canje ni producción.

## 1. Barra de feedback de administrador
Rodolfo quiere recorrer el sitio y dejar feedback pantalla por pantalla, como en OFITIN. Diseñar una barra superior discreta, visible solo a un admin autenticado en el entorno de pruebas. Reutilizar la sesión existente (`useIsAdmin`); no inventar otra autenticación. Incluir pantalla y paso lógico, campo de comentario, enviar, confirmación, opción de copiar si falla y seguimiento por estado. Contexto mínimo: identificador lógico de pantalla/paso, ancho de viewport, idioma y versión; nunca incluir URL completa, query, hash, identificadores de regalos/listas/cupones, contenido de campos, semillas ni claves. No capturas automáticas; si se incorporan, solo por acción explícita y con exclusión de datos sensibles. No scripts externos. Recepción privada, no issues públicos. Coordinar la persistencia y mecanismo de lectura con el frente de infraestructura; la API Signet necesita actualización y la sesión de administrador debe estar disponible antes de validar el envío extremo a extremo. No dar por enviado un comentario si falla el backend.

## 2. Tres estilos ofrecidos para las tarjetas de regalo
Rodolfo confirma: ilustración plana/chata, tarjeta prediseñada de Bitín en 3D para cada tipo de regalo, y tarjeta que crea la persona con su propia IA. Mantener las claves existentes `ilustracion`, `bitin`, `propia` (no alterar códigos persistidos ni regalos previos). `StylePicker.tsx` y `GiftCardArt.tsx` ya ofrecen esos tres estilos: cambiar el arte de Bitín, no añadir una cuarta opción. Diseñar una escena específica por ocasión con aspecto 3D, cálido, adulto y coherente con el personaje aprobado; no reutilizar idéntico render genérico para todas. Mantener el nombre de quien recibe como capa de texto editable, sin incorporar datos de personas a assets. Conservar el flujo de IA propia y sus reglas vigentes. La adaptación 3D de las tarjetas no obliga a reemplazar las escenas 2D de acompañamiento en la interfaz. Revisar pantalla, vista previa, PDF y tarjeta compartida antes de considerar completado.

## 3. Home estacional
Rodolfo pide conservar exactamente el criterio estacional existente: en Navidad la home es navideña, con sus colores y ambientación. Preservar la lógica de `content/temporadaHome.ts`, las clases `hero-bitin-${season}`, los textos, la decoración `SeasonSky` y los CTA por ocasión ya existentes en `home.tsx`. Respetar también Reyes y el estado normal. Integrar Bitín de forma compatible con la ambientación; no imponer una paleta única ni eliminar tematización. Validar visualmente Navidad, Reyes y home normal en móvil/escritorio.

## Validación
No publicar cambios en producción. La barra no debe aparecer a usuarios comunes ni en una compilación Mainnet. Probar acceso admin, cambios de pantalla/paso, teclado/móvil, envío y error sin pérdida del texto, ausencia de datos privados en los metadatos, estilos de tarjeta y regresión de home estacional. Registrar estado de cada punto, commit y prueba realizada para Rodolfo.
