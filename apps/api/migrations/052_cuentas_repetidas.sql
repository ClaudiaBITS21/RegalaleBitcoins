-- aj-016 (handoff 4/12/2026): que una misma persona no junte regalos gratis con cuentas repetidas.
-- Huella del mail en forma canónica (sin «+…» y, en Gmail, sin puntos): solo para comparar en las
-- altas nuevas. Las cuentas que ya existen no se unen. Se completa al arrancar (accounts.ts).
alter table usuarios add column email_canonica bytea;
create index usuarios_email_canonica on usuarios (email_canonica);
-- La segunda cuenta creada desde un mismo navegador recibe la bienvenida al confirmar su mail.
alter table usuarios add column bienvenida_pendiente boolean not null default false;
