-- 0104 — KOPIS, le registre public des spectacles en Corée (2026-12-28).
insert into public.sources (name, type, url)
values ('KOPIS — concerts en Corée', 'kopis', 'https://www.kopis.or.kr')
on conflict (url) where group_id is null do nothing;

-- KOPIS écrit « 캣츠아이 » ; notre fiche ne connaissait que « 카츠아이 ».
update public.groups
set name_aliases = array_append(name_aliases, '캣츠아이')
where slug = 'katseye' and not ('캣츠아이' = any (name_aliases));
