-- Cupones combinados (handoff 2026-12-06, «cupones combinados»). Un cupón puede dar a la vez un
-- descuento, N regalos y M listas, para una o varias ocasiones. Se usa una vez por cuenta y por
-- gestión: los créditos (regalos y listas) por un lado y el descuento por otro.

alter table cupones add column da_regalos integer check (da_regalos between 1 and 1000);
alter table cupones add column da_listas integer check (da_listas between 1 and 1000);
-- Vacío = cualquier ocasión; si no, sirve para cualquiera de las tildadas (ordenadas, sin repetir).
alter table cupones add column ocasiones text[] not null default '{}';

update cupones set da_regalos = da_cantidad where da_unidad = 'regalo';
update cupones set da_listas = da_cantidad where da_unidad = 'lista_otras';
update cupones set ocasiones = array[ocasion] where ocasion is not null;

alter table cupones drop column da_unidad;
alter table cupones drop column da_cantidad;
alter table cupones drop column ocasion;
alter table cupones add constraint cupones_algo check (descuento is not null or da_regalos is not null or da_listas is not null);
alter table cupones add constraint cupones_ocasiones check (
  (cardinality(ocasiones) = 0 or da_regalos is not null or da_listas is not null)
  and array_to_string(ocasiones, ',') ~ '^([a-z]{2,20}(,[a-z]{2,20})*)?$');

-- Cada uso es de una gestión: los créditos o el descuento.
alter table cupon_usos add column tipo text;
update cupon_usos set tipo = case when producto is null then 'creditos' else 'descuento' end;
drop index cupon_usos_una_vez;
create unique index cupon_usos_una_vez on cupon_usos (cupon, usuario_id, tipo) where estado <> 'liberado';
-- Un uso de compra ya confirmado de un cupón que traía créditos: esos créditos ya se acreditaron
-- con el pago, así que también queda tomado el uso de créditos.
insert into cupon_usos (cupon, usuario_id, estado, creado, usado, tipo)
select u.cupon, u.usuario_id, 'usado', u.creado, u.usado, 'creditos'
from cupon_usos u join cupones k on k.codigo = u.cupon
where u.tipo = 'descuento' and u.estado = 'usado' and (k.da_regalos is not null or k.da_listas is not null);
alter table cupon_usos alter column tipo set not null;
alter table cupon_usos add constraint cupon_usos_tipo check (tipo in ('creditos', 'descuento'));

-- En movimientos, la ocasión de un crédito de cupón pasa a ser el conjunto de ocasiones, separado
-- por comas y ordenado («navidad,reyes»). Una sola ocasión se escribe igual que antes, así que los
-- créditos viejos no cambian.
comment on column movimientos.ocasion is 'Ocasiones para las que sirve el crédito, ordenadas y separadas por comas; null = cualquiera';
