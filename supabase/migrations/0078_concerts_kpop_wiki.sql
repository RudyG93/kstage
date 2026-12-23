-- 0078 — Concerts, et Kpop Wiki comme source (2026-12-23).
-- `concert` existe dans l'enum depuis 0001, sans donnée ni lieu où la ranger.
-- Colonnes nullables : seuls les concerts les remplissent.
alter table public.events
  add column if not exists venue text,
  add column if not exists city text,
  add column if not exists country text;

comment on column public.events.country is
  'Concerts seulement. Pays normalisé (cf. scrapers/kpop-wiki/concerts.ts), sert de filtre sur /concerts.';

insert into public.sources (name, type, url)
values
  ('Kpop Wiki — releases', 'kpop_wiki', 'https://kpop.fandom.com/wiki/Category:Releases'),
  ('Kpop Wiki — concerts', 'kpop_wiki_concerts', 'https://kpop.fandom.com/wiki/Category:Concerts')
on conflict (url) where group_id is null do nothing;

-- dbkpop (0077) refuse les robots (HTTP 403 au premier passage) : retiré. Aucun
-- event n'en vient.
delete from public.sources where type = 'dbkpop';
