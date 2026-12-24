-- 0089 — L'audience d'un artiste vu à la télé et absent du site.
--
-- La file mélangeait TEEN TOP et des noms que personne ne suit. Le robot lit
-- leur page Fandom, leurs abonnés YouTube et leurs fans Deezer ; l'administration
-- ne montre que ceux qui comptent, et garde les autres à portée de clic.

alter table public.lineup_unmatched add column if not exists audience jsonb;

comment on column public.lineup_unmatched.audience is
  '{ name, fandomUrl, subs, fans, readAt, onSite } — src/lib/scrapers/debuts/lineup-audience.ts';
