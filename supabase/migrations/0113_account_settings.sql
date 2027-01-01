-- Ce qu'un compte règle pour lui seul.
--
-- `profiles` se lit par tout le monde : c'est la page publique d'un fan. Son fuseau et sa langue y
-- étaient aussi, et la clé du site suffit à lire la table : on pouvait savoir où vit chacun. Ils
-- passent ici, où chaque compte ne voit que sa ligne. Les colonnes de `profiles` partent à la
-- migration suivante, une fois le code en ligne.
create table public.account_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  -- Choisi dans les réglages. Vide : celui de l'appareil.
  time_zone text,
  -- Celui de son dernier appareil : les rappels partent sans navigateur pour le demander.
  device_time_zone text,
  locale text,
  constraint account_settings_zones_known check (
    coalesce(time_zone, 'UTC') ~ '^[A-Za-z0-9_+/-]{1,64}$'
    and coalesce(device_time_zone, 'UTC') ~ '^[A-Za-z0-9_+/-]{1,64}$'
  ),
  constraint account_settings_locale_known check (
    locale is null or locale in ('en', 'fr', 'es', 'pt', 'id', 'ko', 'ja')
  )
);

alter table public.account_settings enable row level security;

create policy "account_settings: own row" on public.account_settings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.account_settings from anon;

insert into public.account_settings (user_id, time_zone, locale)
select id, timezone, locale
from public.profiles
where timezone is not null or locale is not null;
