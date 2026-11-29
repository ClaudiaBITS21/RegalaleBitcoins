-- Contador público de regalos realizados, medidos en sats (handoff 2026-11-29, «contador de
-- regalos realizados»). Un total único por red, desglosado en tres números generales. No se guarda
-- de qué cuenta, regalo, lista ni campaña vino cada suma: en cada regalo, aporte o transferencia
-- solo queda la marca de «ya contado» (en los depósitos, cuántos sats se contaron, para sumar un
-- segundo pago sin contar dos veces el primero). El contador nunca baja.
create table contador (
  red                 text primary key,
  regalos_sats        bigint not null default 0 check (regalos_sats >= 0),
  aportes_sats        bigint not null default 0 check (aportes_sats >= 0),
  transferencias_sats bigint not null default 0 check (transferencias_sats >= 0)
);

-- Lo recibido en la dirección que ya entró al contador, y la última vez que se miró la cadena
-- para eso (null: todavía no se miró nunca, así la primera pasada recorre todo lo anterior).
alter table regalos
  add column contado_sats bigint not null default 0 check (contado_sats >= 0),
  add column contador_visto timestamptz;
alter table aportes
  add column contado_sats bigint not null default 0 check (contado_sats >= 0),
  add column contador_visto timestamptz;
-- Las transferencias suman una vez, cuando quien armó la lista las marca como recibidas. Su
-- equivalente en sats no se guarda (regla 5 de docs/operacion.md): solo que ya se contó.
alter table transferencias add column contada boolean not null default false;
