-- « エスパ », « ストレイキッズ » : le nom d'un groupe au Japon et en Chine. À part de `name_aliases`,
-- que les robots cherchent dans les titres de vidéos : « カード » est KARD, et le mot « carte ».
alter table public.groups add column other_names text[] not null default '{}';
