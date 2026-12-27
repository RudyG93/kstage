-- La page Spotify de chaque disque, demandée à Spotify. On ne garde que son numéro, relu
-- tous les trente jours : leurs conditions interdisent d'accumuler leur catalogue.
alter table public.apple_albums
  add column if not exists spotify_id text check (spotify_id ~ '^[A-Za-z0-9]{22}$');
alter table public.groups
  add column if not exists spotify_checked_at timestamptz;
