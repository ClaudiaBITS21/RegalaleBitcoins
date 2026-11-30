-- Se deja de pedir el link a los aspectos legales (responsable, 30/11): alcanza con la web del
-- exchange; lo que hay que mirar para ver qué tan formal es lo buscamos nosotros ahí.
alter table exchanges drop column link_legal;

-- Análisis interno de cada exchange (responsable, 30/11): la responsable pide de vez en cuando
-- analizar los que quedan sin analizar (o uno en particular) y anota acá el resultado. Nunca es público.
alter table exchanges
  add column analisis text not null default 'sin_analizar' check (analisis in ('sin_analizar', 'ok', 'atencion', 'alerta')),
  add column analisis_nota text check (analisis_nota is null or length(analisis_nota) <= 1000),
  add column analisis_fecha timestamptz;
