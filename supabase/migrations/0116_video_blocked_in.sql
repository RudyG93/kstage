-- Où une vidéo ne s'ouvre pas.
--
-- MBC et SBS bloquent leurs scènes au Japon : la moitié des passages y ouvraient « Vidéo non
-- disponible ». YouTube dit dans quels pays (deux lettres). Vide ou null : elle s'ouvre partout.
alter table public.events
  add column video_blocked_in text[],
  -- Le même passage dans une autre vidéo, pour ces pays-là : MBC y laisse son plan large.
  add column stage_alt_url text;
