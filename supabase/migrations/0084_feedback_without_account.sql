-- 0084 — Donner son avis sans compte.
--
-- La fenêtre laissait écrire, puis refusait l'envoi à qui n'était pas connecté.
-- Zéro message reçu en cinq mois.
--
-- Anti-spam sans compte : trois messages par jour et par expéditeur, cinquante
-- par jour en tout. L'expéditeur est une empreinte de l'adresse réseau, calculée
-- par le serveur avec une clé secrète et la date : elle change chaque jour, ne se
-- remonte pas, et s'efface au bout de 24 h.

alter table public.feedback alter column user_id drop not null;
alter table public.feedback add column if not exists sender_key text
  check (char_length(sender_key) <= 64);

alter table public.feedback drop constraint feedback_body_check;
alter table public.feedback add constraint feedback_body_check
  check (char_length(body) between 10 and 1000);

create index if not exists feedback_sender_idx
  on public.feedback (sender_key, created_at desc) where sender_key is not null;

create or replace function public.submit_anonymous_feedback(
  p_kind text,
  p_body text,
  p_page text,
  p_sender text
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total int;
  v_mine int;
begin
  -- Un envoi à la fois : compter puis écrire devient indissociable.
  perform pg_advisory_xact_lock(hashtextextended('anonymous-feedback', 0));

  update public.feedback set sender_key = null
  where sender_key is not null and created_at <= now() - interval '24 hours';

  select count(*), count(*) filter (where sender_key = p_sender)
    into v_total, v_mine
  from public.feedback
  where sender_key is not null;

  if v_total >= 50 or v_mine >= 3 then
    return false;
  end if;

  insert into public.feedback (user_id, kind, body, page, sender_key)
  values (null, p_kind, p_body, p_page, p_sender);
  return true;
end;
$$;

-- Le serveur seulement : sinon, n'importe qui l'appellerait en inventant
-- l'expéditeur.
revoke execute on function public.submit_anonymous_feedback(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.submit_anonymous_feedback(text, text, text, text)
  to service_role;
