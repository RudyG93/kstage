-- L'Indonésie et ses voisins ont leurs propres numéros chez Apple Music.
alter table public.apple_albums drop constraint apple_albums_stores_check;
alter table public.apple_albums add constraint apple_albums_stores_check
  check (stores <@ array['us', 'jp', 'kr', 'id'] and cardinality(stores) > 0);
