-- 0102 — Trois tables vides que rien ne lit (Rudy, 2026-12-27).
--
-- Les suggestions de visiteurs sont passées dans `feedback` (0045, 0085), et le
-- « gagnant du mois » n'a jamais été calculé. Aucune clé étrangère, fonction ou vue
-- ne pointait dessus. Sans `cascade` : si quelque chose en dépendait, on s'arrête.
drop table if exists public.event_suggestions;
drop table if exists public.artist_suggestions;
drop table if exists public.monthly_winner;

-- Ne servait qu'aux deux premières.
drop type if exists public.suggestion_status;
