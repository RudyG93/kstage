-- 0091 — Les artistes peu suivis passent au second plan.
--
-- Le site montrait 357 artistes sur le même plan : Bliss, une sortie et aucune
-- chaîne, à côté d'aespa. Ils ne sont pas supprimés : leur page, la recherche et
-- ceux qui les suivent les gardent. Ils quittent les listes générales.

alter table public.groups add column if not exists discreet boolean not null default false;
alter table public.groups add column if not exists discreet_locked boolean not null default false;
alter table public.groups add column if not exists wiki_page text;

comment on column public.groups.discreet is
  'Absent des listes générales (accueil, calendrier, clips, annuaire). Recalculé chaque jour par src/lib/groups/prominence.ts.';
comment on column public.groups.discreet_locked is
  'Choisi à la main dans l’administration : le robot n’y touche plus.';
comment on column public.groups.wiki_page is
  'Titre exact de sa page Kpop Wiki, une fois reconnue (date de débuts ou membres). « Bliss (duo) », pas « Bliss ».';
