-- Exchanges, link de invitación (versión gratis): handoff 2026-11-29 y plan
-- docs/analisis/2026-11-29-plan-exchanges.md (E1 a E7 aprobados por la responsable el 29/11).
-- Lista cerrada: nada es público hasta que un admin lo aprueba. Solo datos del exchange, nunca de
-- las personas que llegan por su link (esas se cuentan en embudo_semana, con el origen ex:<slug>).
create table exchanges (
  id          bigserial primary key,
  usuario_id  uuid not null unique references usuarios (id) on delete cascade,
  nombre      text not null check (length(nombre) between 2 and 40),
  slug        text unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$'),
  link_compra text not null check (link_compra ~ '^https://[^\s]+$' and length(link_compra) <= 300),
  paises      text[] not null check (cardinality(paises) between 1 and 30),
  estado      text not null default 'borrador' check (estado in ('borrador', 'pendiente', 'activo', 'pausado')),
  -- Aparecer primero en «Quiero vender» (plus pago). Todavía no tiene parte visible.
  plus        boolean not null default false,
  -- E5: el mail de la cuenta tiene que ser del dominio del exchange, salvo excepción del admin.
  excepcion_dominio boolean not null default false,
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  aprobado    timestamptz
);

create table exchanges_logos (
  exchange_id bigint primary key references exchanges (id) on delete cascade,
  datos       bytea not null check (octet_length(datos) between 100 and 300000),
  creado      timestamptz not null default now()
);

-- «Me interesa» de la vidriera: un aviso por exchange, función y día (para no llenar de mails).
create table exchanges_interes (
  exchange_id bigint not null references exchanges (id) on delete cascade,
  funcion     text not null check (funcion ~ '^[a-z_]{1,32}$'),
  dia         date not null default current_date,
  primary key (exchange_id, funcion, dia)
);
