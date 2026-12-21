-- Contenido público editorial, separado del regalo y de los datos de autocustodia.
create table bitin_escenas (
  escena text primary key check (escena in ('home', 'homeLista', 'entrada', 'bienvenida', 'palabras', 'billetera', 'guia', 'direccion', 'exchange', 'confirmar', 'cara', 'enviado', 'programado', 'opciones', 'regalar', 'personalizar', 'montoRegalo', 'listaCrear', 'listaInvitado', 'listaMonto', 'listaPesos')),
  visible boolean not null default true,
  titulo text check (char_length(titulo) <= 100),
  texto text check (char_length(texto) <= 650),
  texto_de text check (char_length(texto_de) <= 650),
  actualizado timestamptz not null default now()
);
-- Conserva las tarjetas históricas; suma el arte automático de Bitín.
alter table regalos drop constraint regalos_estilo_check;
alter table regalos add constraint regalos_estilo_check
  check (estilo in ('ilustracion', 'mano', 'elegante', 'realista', 'propia', 'bitin'));
