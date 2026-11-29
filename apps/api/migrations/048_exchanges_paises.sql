-- Un exchange puede operar en cualquier país (responsable, 29/11): hasta los 249 de ISO 3166.
alter table exchanges drop constraint exchanges_paises_check;
alter table exchanges add constraint exchanges_paises_check check (cardinality(paises) between 1 and 250);
