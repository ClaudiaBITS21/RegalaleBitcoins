-- aj-015 (handoff 4/12/2026): un barrido programado puede ser el recupero de quien regaló. Al
-- difundirlo, el regalo queda «recuperado» y no «reclamado».
alter table difusiones add column tipo text not null default 'reclamo' check (tipo in ('reclamo', 'recupero'));
