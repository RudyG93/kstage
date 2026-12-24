-- 0082 — Émissions « best of » et tableau d'affichage de Show Champion.
--
-- Certaines semaines, une émission rediffuse d'anciens passages (« 하이라이트 »
-- chez Show Champion, bilan de l'année chez Music Core). Personne n'y chante :
-- la page disait « programme pas encore connu » pour toujours.
alter table public.show_episodes
  add column if not exists best_of boolean not null default false;

comment on column public.show_episodes.best_of is
  'Rediffusion d''anciens passages : aucun nouveau passage à attendre.';

-- Le diffuseur y publie le programme la VEILLE. robots.txt : « Allow: / »
-- (vérifié le 2026-12-24).
insert into public.sources (name, type, url)
values (
  'MBC Plus Show Champion',
  'music_shows',
  'https://m.mbcplus.com/web/program/contentList.do?searchCondition=001005&programMenuSeq=220&programInfoSeq=67'
)
on conflict (url) where group_id is null do nothing;
