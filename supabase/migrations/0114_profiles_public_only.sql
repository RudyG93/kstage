-- `profiles` ne garde que ce que la page publique montre.
--
-- Le fuseau et la langue vivent dans `account_settings` depuis la migration 0113 ; le rôle et la
-- formule n'ont jamais servi (l'administration se décide par adresse e-mail), et disaient à
-- n'importe qui quels comptes viser. À appliquer une fois en ligne le code qui lit la nouvelle
-- table.
insert into public.account_settings (user_id, time_zone, locale)
select id, timezone, locale
from public.profiles
where timezone is not null or locale is not null
on conflict (user_id) do nothing;

drop trigger if exists profiles_protect_privileges on public.profiles;
drop function if exists public.protect_profile_privileges();
alter table public.profiles
  drop column timezone,
  drop column locale,
  drop column role,
  drop column tier;
drop type public.user_role;
drop type public.tier_type;

-- Deux fonctions que plus rien n'appelle. La première donnait à qui la demandait la liste des
-- derniers inscrits.
drop function public.recent_activity(integer);
drop function public.group_event_counts();
