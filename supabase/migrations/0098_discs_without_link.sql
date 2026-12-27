-- 0098 — Un album dont MusicBrainz n'a pas l'adresse est listé quand même (cf. 0097).
--
-- « NEVER SAY NEVER » manquait à ZEROBASEONE : connu, daté, mais sans lien. Le site
-- propose alors une recherche chez Spotify.
alter table public.discs drop constraint if exists discs_check;
