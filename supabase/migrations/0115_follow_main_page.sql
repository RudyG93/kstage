-- Quand la page d'une personne change de place, ce qui y menait la suit.
--
-- Une membre reçoit sa page de soliste, ou son groupe se sépare : sa fiche se rattache à une autre
-- (`canonical_id`). Ses fiches dans d'autres groupes restaient sur l'ancienne, et le cœur posé par
-- un fan (`bias_member_id`) s'éteignait sans rien dire.
create function public.follow_main_page() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  -- Celle qui devient la page principale n'est plus rattachée à personne.
  update public.members
  set canonical_id = nullif(new.canonical_id, id)
  where canonical_id = new.id;
  update public.profiles set bias_member_id = new.canonical_id where bias_member_id = new.id;
  update public.events set member_id = new.canonical_id where member_id = new.id;
  return null;
end;
$$;

revoke execute on function public.follow_main_page() from public, anon, authenticated;

create trigger members_follow_main_page
  after update of canonical_id on public.members
  for each row
  when (new.canonical_id is not null and new.canonical_id is distinct from old.canonical_id)
  execute function public.follow_main_page();
