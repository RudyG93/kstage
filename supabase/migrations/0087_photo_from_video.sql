-- 0087 — Un portrait choisi dans une vidéo officielle garde le lien vers elle.
--
-- Même règle que pour les photos libres (0086) : d'où vient l'image se lit sur la
-- page de l'artiste. La base refuse l'une sans l'autre.

alter table public.members drop constraint members_photo_credit_check;
alter table public.members add constraint members_photo_credit_check check (
  (photo_credit is not null) = (coalesce(photo_source_key, '') ~ '^(commons|youtube):')
);
