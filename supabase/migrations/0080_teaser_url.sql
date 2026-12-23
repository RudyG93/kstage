-- `events.teaser_url` : le teaser officiel d'une sortie annoncée.
--
-- Le scan quotidien des chaînes officielles lisait déjà ces vidéos et les
-- jetait. Elles servent maintenant à deux choses : annoncer la sortie quand la
-- description porte une date, et proposer « Watch teaser » sur les sorties déjà
-- connues par une autre source.
--
-- Colonne à part et non `source_url`, qui est la clé d'idempotence de la source
-- d'origine (kpopofficial, wiki) et ne doit pas bouger.

alter table public.events add column if not exists teaser_url text;

comment on column public.events.teaser_url is
  'Teaser officiel (YouTube) d''une sortie à venir. Écrit par teaser-ingest.ts.';
