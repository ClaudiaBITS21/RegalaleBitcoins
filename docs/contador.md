# Contador de regalos realizados

Handoff 2026-11-29 («contador de regalos realizados y comparativa»). Código: `apps/api/src/contador.ts`.

- **Qué suma:** lo recibido en cada regalo y en cada aporte en bitcoin a una lista (confirmado o en la
  mempool), y las transferencias en moneda local que quien armó la lista marcó como recibidas (o
  convertidas), al precio del día y con un máximo de USD 250 cada una.
- **Qué no suma:** tandas, sats prometidos y pagos por el servicio. Las redes de prueba no se mezclan
  con mainnet: cada red tiene su propio total.
- **Cuándo:** en la tarea programada (`POST /api/tareas/difusiones`), hasta 40 regalos, 40 aportes y 40
  transferencias por pasada. La primera vez se mira todo lo anterior (carga inicial). Un regalo o aporte
  se vuelve a mirar cada 6 horas durante sus primeros 30 días, por si llega un segundo pago.
- **Nunca baja:** recuperar, abrir o no abrir un regalo no cambia nada.
- **Privacidad:** un total por red con tres números generales (`contador`). En cada regalo y aporte
  queda solo cuánto se contó (`contado_sats`, lo mismo que se ve en la red) y en cada transferencia
  que ya se contó (`contada`); su equivalente en sats no se guarda (regla 5 de `docs/operacion.md`).
- **Público:** `GET /api/contador` devuelve solo el hito (serie 1-2-5 sobre el 21: 210 mil, 420 mil,
  1,05 millones…), o `null` por debajo del piso de 1,05 millones. El total exacto y el desglose se ven
  solo en el admin.
- **Monedas:** hoy hay precio para USD y ARS. Las transferencias en otras monedas quedan sin contar
  hasta tener fuente.
