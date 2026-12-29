-- 0107 — Ce que nomme la vidéo d'un passage : « Lovesick - 채령 (ITZY) ».
--
-- Un passage dit le groupe, pas la chanson : la page d'un comeback comptait ceux d'une autre
-- sortie. Et le titre dit si c'est bien notre artiste, ou un homonyme.
alter table public.events
  add column if not exists stage_title text check (char_length(stage_title) between 1 and 300);
