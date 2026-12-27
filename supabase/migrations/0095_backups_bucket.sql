-- 0095 — Un espace privé pour la sauvegarde quotidienne du catalogue.
--
-- L'offre gratuite de Supabase ne sauvegarde rien. Aucune policy sur `storage.objects`
-- pour ce bucket : seul le `service_role` y lit et y écrit.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('backups', 'backups', false, 52428800, array['application/gzip'])
on conflict (id) do nothing;
