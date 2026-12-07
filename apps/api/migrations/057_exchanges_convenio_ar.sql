-- Exchanges que operan en Argentina (handoff 7/12/2026): la RG CNV 1172/2026 pide un convenio firmado
-- para referir clientes a un PSAV inscripto. Hasta que un admin lo marque, el exchange no se muestra
-- a visitantes de Argentina (el resto de sus países, normal).
alter table exchanges add column convenio_ar timestamptz;
