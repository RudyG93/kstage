-- 0077 — 3ᵉ source de comebacks : dbkpop.com (2026-12-23).
-- Sans cette row, le cron scrape-comebacks saute la source sans bruit.
-- Idempotent via l'index partiel 0055.
insert into public.sources (name, type, url)
values ('dbkpop — monthly comebacks and debuts', 'dbkpop', 'https://dbkpop.com/category/releases/')
on conflict (url) where group_id is null do nothing;
