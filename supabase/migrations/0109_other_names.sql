-- « 카리나 », « カリナ » : le nom d'un membre dans un autre alphabet, et son état civil en coréen.
-- Un fan coréen ou japonais tape celui-là, et ne trouvait personne (2027-01-02).
-- `null` : sa page de Kpop Wiki n'a pas encore été lue. Vide : lue, elle n'en dit rien.
alter table public.members add column other_names text[];
