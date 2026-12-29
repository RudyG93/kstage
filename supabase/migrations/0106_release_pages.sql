-- 0106 — Une page par comeback.
--
-- Ce que Kpop Wiki dit d'une sortie : sa liste de titres, le principal, ses teasers. À part de
-- `events`, dont les dates viennent d'ailleurs ; ceci se partage en citant le wiki (CC BY-SA 3.0).
create table if not exists public.release_pages (
  event_id uuid primary key references public.events(id) on delete cascade,
  wiki_page text not null check (char_length(wiki_page) between 1 and 300),
  kind text not null check (kind in ('album', 'ep', 'single')),
  title_tracks text[] not null default '{}',
  tracks jsonb not null default '[]'::jsonb check (jsonb_typeof(tracks) = 'array'),
  videos jsonb not null default '[]'::jsonb check (jsonb_typeof(videos) = 'array'),
  updated_at timestamptz not null default now()
);

alter table public.release_pages enable row level security;

-- La lecture de `events` passe par ses propres règles : une sortie masquée, ou d'un artiste
-- sans image, cache aussi sa page.
create policy "release pages readable with their event" on public.release_pages
  for select using (
    exists (select 1 from public.events e where e.id = event_id and not e.hidden)
  );

revoke insert, update, delete, truncate, references, trigger on public.release_pages from anon, authenticated;

-- L'adresse de la page est refaite pour toutes : ces vingt et une n'ont jamais servi.
update public.events set slug = null where type = 'release' and slug is not null;
