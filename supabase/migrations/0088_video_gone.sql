-- 0088 — Un clip retiré de YouTube ne se montre plus, et revient s'il revient.
--
-- La page d'un clip supprimé n'affichait qu'un cadre gris. `hidden` seul ne dit
-- pas pourquoi : on ne pourrait plus distinguer « supprimé par le label » de
-- « écarté à la main », ni donc remontrer le premier quand il réapparaît.

alter table public.events add column if not exists video_gone_at timestamptz;

comment on column public.events.video_gone_at is
  'Vidéo absente de YouTube depuis cette date. Posée et retirée par le robot Clips manquants.';
