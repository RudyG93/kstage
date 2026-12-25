-- 0092 — Où écouter une sortie.
--
-- La page des sorties nommait le site qui avait donné la date, avec ou sans lien,
-- parfois la page de toute une année. On veut mener au disque lui-même.

alter table public.events add column if not exists apple_music_id bigint;

comment on column public.events.apple_music_id is
  'Album chez Apple Music, reconnu par le nom et la date (src/lib/scrapers/apple-music.ts).';
