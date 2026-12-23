-- `profiles.locale` : la langue du compte.
--
-- À l'écran, la langue vient d'un cookie ou du navigateur. Une notification, le
-- digest et le calendrier abonné partent sans navigateur : ils ont besoin de la
-- connaître. NULL = jamais choisie, donc anglais.
--
-- La valeur est contrôlée ici aussi : la policy « update own » laisse un compte
-- écrire sa ligne directement (cf. 0072). Ajouter une langue au site demande
-- d'élargir cette contrainte.

alter table public.profiles add column if not exists locale text;

alter table public.profiles drop constraint if exists profiles_locale_known;
alter table public.profiles
  add constraint profiles_locale_known check (locale is null or locale in ('en', 'fr'));

comment on column public.profiles.locale is
  'Langue des notifications et du calendrier abonné. Écrite par src/lib/i18n/actions.ts.';
