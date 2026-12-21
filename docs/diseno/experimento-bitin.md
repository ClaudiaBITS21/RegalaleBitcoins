# Experimento visual: Bitín y Confeti

Rama de revisión visual, no fusionar ni desplegar a producción sin aprobación expresa de Rodolfo.

- La web es para regalar. Se mantiene la marca, Bricolage Grotesque y DM Sans, los colores Confeti y las entradas reales a regalar, abrir y armar listas.
- Portada más cálida y editorial, Bitín 2D de pie con globo y caja de temporada; la Navidad se distingue por el verde de la gráfica. Se reutilizan las dos poses ya aprobadas.
- Bitín acompaña el inicio de regalar y el invitado de una lista (especialmente quien no conoce bitcoin). Puede ocultarse y volver a mostrarse. La tarjeta real de la lista es protagonista.
- No se modifica la recepción guiada ya integrada, ni los datos o montos de regalos, ni el protocolo de respaldo, direcciones, pagos, límites, custodias, privacidad, backend o rutas.
- Las pantallas de gestión y seguridad conservan sus componentes y jerarquía: reciben solo los ajustes generales de color de fondo, borde y tarjetas. No se añaden scripts ni dependencias.
- Textos incorporados en es vos/tú, en, pt, it. Revisar traducciones y contraste con QA.
- El prototipo no representa un nuevo flujo de fondos. Validar con CI, móvil y escritorio y regalos simulados antes de cualquier publicación.

## Variante híbrida 3D
La portada usa un WebP transparente de Bitín 3D con regalo, optimizado y autoalojado. Las ayudas de pasos conservan el 2D de la versión ya aprobada. La alternativa íntegramente Confeti 2D está en la rama experimento/bitin-confeti-web. La variante híbrida no altera los procesos y no se publica.
