-- Les formulaires de proposition (événement, artiste) n'existent plus : la fenêtre
-- « Un avis ? » les remplace. Les deux tables restaient ouvertes en écriture à
-- tout compte connecté, par l'API, sans limite d'envois et sans que personne ne
-- lise ce qui y arrive. On ferme la porte ; les tables (vides) restent.
drop policy if exists "event_suggestions: own rows insert" on public.event_suggestions;
drop policy if exists "artist_suggestions: insert own" on public.artist_suggestions;
