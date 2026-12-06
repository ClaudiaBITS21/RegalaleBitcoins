-- Franja «Te invita…» para quien entra por el link de un cupón (6/12/2026): el nombre de quien lo
-- promueve (un medio, una empresa, un evento). Con el nombre y el logo, la web muestra la franja.
alter table cupones add column socio text check (socio is null or length(socio) between 1 and 60);
