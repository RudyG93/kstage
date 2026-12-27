-- 0099 — Les disques de chaque artiste chez Apple Music, boutique par boutique.
--
-- Un même disque a souvent un numéro par pays. MusicBrainz n'en donne qu'un, sans dire
-- d'où : sur 82 liens, 22 étaient morts au Japon (2026-12-27). Ici, un numéro n'existe
-- qu'avec les boutiques où on l'a vu. `discs` garde les adresses Spotify.
create table if not exists public.apple_albums (
  group_id uuid not null references public.groups(id) on delete cascade,
  album_id bigint not null check (album_id > 0),
  title text not null check (char_length(title) between 1 and 300),
  kind text not null check (kind in ('album', 'ep', 'single')),
  released_on date not null,
  stores text[] not null check (stores <@ array['us', 'jp', 'kr'] and cardinality(stores) > 0),
  primary key (group_id, album_id)
);

alter table public.apple_albums enable row level security;

create policy "apple albums readable once group pictured" on public.apple_albums
  for select using (
    group_id in (select g.id from public.groups g where g.image_url is not null)
  );

revoke insert, update, delete, truncate, references, trigger on public.apple_albums from anon, authenticated;
