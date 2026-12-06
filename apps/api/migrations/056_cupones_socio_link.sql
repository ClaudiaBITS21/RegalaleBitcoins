-- Franja «Te invita…» (6/12/2026): el link al sitio de quien promueve el cupón. El nombre y el logo
-- de la franja llevan ahí, en otra pestaña. Solo https.
alter table cupones add column socio_link text check (socio_link is null or (socio_link like 'https://%' and length(socio_link) <= 300));
