-- Link a los términos o aspectos legales del exchange (responsable, 29/11): para revisarlos antes de
-- aprobarlo. No es público. Los ya cargados quedan sin link hasta que lo completen.
alter table exchanges add column link_legal text check (link_legal is null or (link_legal ~ '^https://[^\s]+$' and length(link_legal) <= 300));
