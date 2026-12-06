-- Conector MCP de cupones para In House (handoff 2026-12-06). La API es servidor de autorización
-- (OAuth 2.1 con PKCE S256 y registro dinámico) y recurso protegido para /api/mcp. Los tokens son
-- opacos, al azar, y se guardan solo como hash (SHA-256). Sirven solo en /api/mcp.

-- Clientes registrados (registro dinámico, RFC 7591). Solo con redirecciones de la lista fija.
create table oauth_clientes (
  id             text primary key check (id ~ '^c_[A-Za-z0-9_-]{22}$'),
  nombre         text not null default '' check (length(nombre) <= 100),
  redirecciones  text[] not null,
  creado         timestamptz not null default now()
);

-- Un pedido de autorización, mientras la persona decide en la pantalla de consentimiento.
create table oauth_pedidos (
  id          text primary key check (id ~ '^[A-Za-z0-9_-]{22}$'),
  cliente     text not null references oauth_clientes (id) on delete cascade,
  redireccion text not null,
  desafio     text not null check (desafio ~ '^[A-Za-z0-9_-]{43}$'),
  estado_cli  text,
  recurso     text not null,
  vence       timestamptz not null
);

-- Una conexión autorizada por un admin: la ve y la revoca desde el panel.
create table oauth_conexiones (
  id          bigserial primary key,
  cliente     text not null references oauth_clientes (id) on delete cascade,
  usuario_id  uuid not null references usuarios (id) on delete cascade,
  creada      timestamptz not null default now(),
  ultimo_uso  timestamptz,
  revocada    timestamptz
);

-- Códigos de autorización (de un uso, 10 minutos) y tokens (acceso: 1 hora; renovación: 30 días,
-- rotan en cada uso). Solo el hash.
create table oauth_codigos (
  hash        bytea primary key,
  conexion    bigint not null references oauth_conexiones (id) on delete cascade,
  redireccion text not null,
  desafio     text not null,
  recurso     text not null,
  vence       timestamptz not null,
  usado       timestamptz
);

create table oauth_tokens (
  hash      bytea primary key,
  conexion  bigint not null references oauth_conexiones (id) on delete cascade,
  tipo      text not null check (tipo in ('acceso', 'renovacion')),
  vence     timestamptz not null,
  usado     timestamptz
);
create index oauth_tokens_conexion on oauth_tokens (conexion);

-- De dónde salió cada cupón: del admin o del conector (con la conexión que lo creó).
alter table cupones add column origen text not null default 'admin' check (origen in ('admin', 'conector'));
alter table cupones add column conexion bigint references oauth_conexiones (id);
create index cupones_conector on cupones (creado) where origen = 'conector';
