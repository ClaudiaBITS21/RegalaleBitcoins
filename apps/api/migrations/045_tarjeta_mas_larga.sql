-- La tarjeta cifrada puede llevar a qué equivale el monto (handoff 2026-11-29): un poco más larga.
alter table regalos drop constraint regalos_tarjeta_check;
alter table regalos add constraint regalos_tarjeta_check check (tarjeta is null or (tarjeta ~ '^t1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+$' and length(tarjeta) <= 3000));
