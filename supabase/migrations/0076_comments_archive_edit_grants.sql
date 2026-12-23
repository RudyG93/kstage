-- comments_archive_edit() n'est appelée que par son trigger : l'exposer en RPC
-- à anon/authenticated ne sert à rien et déclenche l'advisor « SECURITY DEFINER
-- exécutable publiquement ». Même traitement que handle_new_user (0034). Le
-- trigger n'est pas affecté : Postgres ne vérifie EXECUTE qu'à sa création.
revoke execute on function public.comments_archive_edit() from public, anon, authenticated;
