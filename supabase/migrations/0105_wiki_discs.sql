-- 0105 — Les pages Spotify notées sur Kpop Wiki.
--
-- MusicBrainz en connaît sept sur dix. Le wiki en ajoute, avec le numéro Apple Music à côté :
-- la preuve que c'est le même disque. À part de `discs`, dont le contenu est libre de droits
-- (CC0) ; celui-ci se partage en citant le wiki (CC BY-SA).
create table if not exists public.wiki_discs (
  group_id uuid not null references public.groups(id) on delete cascade,
  spotify_id text not null check (spotify_id ~ '^[A-Za-z0-9]{22}$'),
  title text not null check (char_length(title) between 1 and 300),
  kind text not null check (kind in ('album', 'ep', 'single')),
  released_on date not null,
  apple_music_id bigint check (apple_music_id > 0),
  primary key (group_id, spotify_id)
);

create index if not exists wiki_discs_released_on_idx on public.wiki_discs (released_on);

alter table public.wiki_discs enable row level security;

create policy "wiki discs readable once group pictured" on public.wiki_discs
  for select using (
    group_id in (select g.id from public.groups g where g.image_url is not null)
  );

revoke insert, update, delete, truncate, references, trigger on public.wiki_discs from anon, authenticated;
