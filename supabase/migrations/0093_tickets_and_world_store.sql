-- 0093 — Billetterie, et la bonne boutique Apple Music.
--
-- 94 des 223 albums reliés n'existaient que dans la boutique japonaise : un
-- visiteur d'un autre pays tombait sur une page vide. Chaque disque garde
-- maintenant ses deux numéros.

alter table public.events add column if not exists apple_music_world_id bigint;
alter table public.events add column if not exists ticket_url text;

comment on column public.events.apple_music_id is
  'Album dans la boutique japonaise d''Apple Music. Souvent absent des autres pays.';
comment on column public.events.apple_music_world_id is
  'Le même album dans la boutique américaine, valable partout hors Japon.';
comment on column public.events.ticket_url is
  'Billetterie officielle du concert (src/lib/scrapers/lawson-ticket.ts pour le Japon).';
