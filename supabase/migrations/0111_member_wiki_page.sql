-- La page de chaque membre sur Kpop Wiki, telle que la cite celle de son groupe : « Renjun », « Felix »,
-- « Hyunjin (Stray Kids) ». Une sortie en solo y mène ; son nom seul, lui, peut être celui d'un autre.
-- `null` : le robot des membres ne l'a pas encore relevée.
alter table public.members add column wiki_page text;
