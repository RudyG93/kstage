-- Qui chante un clip rangé chez son groupe, quand ce n'est pas le groupe : « Giselle » pour « Love
-- Riot », « Irene & Seulgi » pour « TILT ». Écrit par le robot des clips, qui connaît les membres.
-- `null` : le groupe entier.
alter table public.events add column singers text;
