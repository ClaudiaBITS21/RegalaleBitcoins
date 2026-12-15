# Bitín y recepción de regalos (GPT, 15/12/2026)

Estado: INTEGRADO en la rama `claude/bitin-recepcion-real` (sin merge hasta que Rodolfo apruebe la vista previa)

Origen: Drive, carpeta «Claude y GPT», archivo «2026-12-15 GPT - Regalale Bitcoin Bitín recepción.html»
(prototipo navegable con datos de ejemplo; no se copia acá porque trae imágenes embebidas).

## Qué pidió Rodolfo (vía GPT)

- Bitín 2D Confeti, de pie, al costado de un globo, como anfitrión de quien recibe bitcoin por
  primera vez: cálido, confiable, no infantil. Explica por qué importa cada paso, sin repetir la
  instrucción de la pantalla. Una decisión por pantalla.
- Bienvenida con la tarjeta original del regalo (no un emoji ni montos inventados) y la pregunta:
  ¿te acompaño o ya sabés cómo? Quien sabe va directo y puede volver a ver a Bitín.
- Respetar los pasos reales, el criterio de montos (sin sats para quien recibe, valor solo si quien
  regala lo eligió) y todas las validaciones. Idiomas y vos/tú.
- Rama nueva de Claude, vista previa con regalos de prueba del sistema real, celu y compu.
  **No fusionar ni desplegar** hasta que Rodolfo lo vea.
- El caso «invitado sin bitcoin que aporta a una lista» queda para después.

## Cómo quedó

- `apps/web/src/claim/Bitin.tsx`, textos `bitin.*` en es/tu/en/pt/it, estilos `.bitin*` en `styles.css`.
- Poses recortadas de la lámina del mediakit (PR #252): `apps/web/src/bitin/bitin-saludo.webp` y
  `bitin-camina.webp` (fondo transparente). La pose sentada no se usa: el pedido es «de pie».
- Recorrido real: `/abrir` → tarjeta + bienvenida → 4 palabras → ¿billetera? → crear y respaldo
  (si no tiene) → dirección → confirmar → ¡Listo! (enviado o programado) → ¿Qué hago…?
- Sin barra de progreso: la cantidad de pasos cambia según tenga billetera o no.
- Capturas: `node apps/e2e/bitin.ts` (cadena simulada, tarjeta cifrada como la arma la web).
