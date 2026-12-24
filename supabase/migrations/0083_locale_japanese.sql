-- 0083 — Le japonais entre dans les langues du compte (cf. 0081).
alter table public.profiles drop constraint if exists profiles_locale_known;
alter table public.profiles
  add constraint profiles_locale_known check (locale is null or locale in ('en', 'fr', 'ja'));
