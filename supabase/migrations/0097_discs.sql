-- 0097 — Les disques d'un artiste, et où les écouter (MusicBrainz).
--
-- `events` garde l'actualité : une sortie y est une DATE du calendrier. Ici, un disque
-- est une œuvre, avec son adresse. Les deux ne se remplissent pas au même endroit.

alter table public.groups
  add column if not exists mbid uuid,
  add column if not exists discs_checked_at timestamptz;

comment on column public.groups.mbid is 'Identifiant de l''artiste chez MusicBrainz.';

create table if not exists public.discs (
  group_id uuid not null references public.groups(id) on delete cascade,
  mbid uuid not null,
  title text not null check (char_length(title) between 1 and 300),
  kind text not null check (kind in ('album', 'ep', 'single')),
  released_on date not null,
  spotify_id text check (spotify_id ~ '^[A-Za-z0-9]{22}$'),
  apple_music_id bigint check (apple_music_id > 0),
  primary key (group_id, mbid),
  -- Un disque sans adresse n'a rien à offrir au visiteur.
  check (spotify_id is not null or apple_music_id is not null)
);

create index if not exists discs_released_on_idx on public.discs (released_on);

alter table public.discs enable row level security;

-- Même règle que les membres : visible dès que l'artiste a une image.
create policy "discs readable once group pictured" on public.discs
  for select using (
    group_id in (select g.id from public.groups g where g.image_url is not null)
  );

revoke insert, update, delete, truncate, references, trigger on public.discs from anon, authenticated;
