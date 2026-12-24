-- 0086 — Le crédit des photos libres (Wikimedia Commons).
--
-- Ces photos sont gratuites à une condition : nommer l'auteur et la licence. La
-- base refuse donc une photo libre sans crédit, et un crédit resté sur une photo
-- remplacée : il attribuerait l'image d'un autre à cet auteur.

alter table public.members add column if not exists photo_credit jsonb;

alter table public.members add constraint members_photo_credit_check check (
  (photo_credit is not null) = (coalesce(photo_source_key, '') like 'commons:%')
);
