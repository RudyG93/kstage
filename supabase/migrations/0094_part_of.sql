-- 0094 — Les sous-unités qui sortent tout sous le nom de leur groupe.
--
-- « Moon », « Sun », « Neptune » : cherchés par leur nom, les robots leur donneraient
-- les sorties de Moon Byul ou une chaîne d'astronomie. Leurs clips sont déjà sur la
-- page de tripleS. MISAMO ou UAU, qui ont les leurs, n'ont pas ce lien.

alter table public.groups
  add column if not exists part_of uuid references public.groups(id) on delete set null;

comment on column public.groups.part_of is
  'Sous-unité dont tout paraît sous le nom de ce groupe (« tripleS Moon »). Les robots ne cherchent rien à son nom, et l''annuaire ne la liste pas.';
