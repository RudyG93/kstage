-- 0079 — Un groupe n'est publié qu'avec une image (2026-12-23).
-- Le robot ajoute les nouveaux groupes avant d'avoir trouvé leur photo : le site
-- affichait alors une initiale sur fond gris. La règle vit ici plutôt que dans
-- chaque requête : listes, calendrier, recherche, clips et pages la suivent
-- toutes, et une future requête ne pourra pas l'oublier.
-- Les robots et l'admin passent par `service_role`, qui ignore la RLS : ils
-- continuent de voir le groupe et de lui chercher une image.
drop policy if exists "groups readable by all" on public.groups;
create policy "groups readable once pictured" on public.groups
  for select using (image_url is not null);

-- Sous-requête sans corrélation : Postgres la calcule une fois par requête.
drop policy if exists "events readable by all" on public.events;
create policy "events readable once group pictured" on public.events
  for select using (
    group_id in (select g.id from public.groups g where g.image_url is not null)
  );

drop policy if exists "members readable by all" on public.members;
create policy "members readable once group pictured" on public.members
  for select using (
    group_id in (select g.id from public.groups g where g.image_url is not null)
  );
