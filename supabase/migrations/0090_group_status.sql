-- 0090 — Séparations et pauses, lues sur Kpop Wiki.
--
-- Rien ne lisait ces nouvelles : 4 groupes sur 276 portaient une date de
-- séparation, alors qu'une vingtaine l'avaient annoncée. Et « En pause » se
-- devinait au temps passé depuis la dernière sortie : VIVIZ l'était à tort.

alter table public.groups add column if not exists on_hiatus boolean not null default false;
alter table public.members add column if not exists on_hiatus boolean not null default false;

comment on column public.groups.on_hiatus is
  'Pause annoncée. Posé par src/lib/scrapers/kpop-wiki/group-status.ts, jamais déduit.';
comment on column public.members.on_hiatus is
  'Membre en pause (champ « inactive » de Kpop Wiki). Même robot.';
