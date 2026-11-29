-- Foto opcional del «equivale a…» (handoff 2026-11-29): aparte de la imagen de la tarjeta, con las
-- mismas reglas que la imagen propia (se achica y se le sacan los metadatos en el navegador). Se ve
-- solo en la página donde se abre el regalo.
create table fotos_equivale (
  regalo_id text primary key references regalos (id) on delete cascade,
  tipo      text not null check (tipo in ('image/webp', 'image/jpeg', 'image/png')),
  datos     bytea not null check (octet_length(datos) between 100 and 600000),
  creada    timestamptz not null default now()
);
