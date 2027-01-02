-- Le mois de naissance, pour ne lire que les anniversaires d'un mois.
--
-- Le calendrier relisait tous les membres et tous les artistes pour chaque mois affiché : 270 Ko, sur
-- les 5 Go que Supabase offre par mois. Une fonction, et pas une colonne : la sauvegarde recopie
-- toutes les colonnes, et une colonne calculée refuse d'être remplie.
create function public.birth_month(public.members)
returns smallint
language sql
immutable
set search_path = ''
as $$ select extract(month from $1.birthday)::smallint $$;

grant execute on function public.birth_month(public.members) to anon, authenticated, service_role;
