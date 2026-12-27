-- 0096 — Espagnol, portugais, indonésien et coréen dans les langues du compte (cf. 0083).
alter table public.profiles drop constraint if exists profiles_locale_known;
alter table public.profiles
  add constraint profiles_locale_known
  check (locale is null or locale in ('en', 'fr', 'es', 'pt', 'id', 'ko', 'ja'));
