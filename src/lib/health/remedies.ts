// Les robots que l'administration peut lancer, et quoi faire de chaque problème
// de données : un problème affiché doit toujours dire comment il se résout.

/** Crons déclenchables depuis /admin/robots — liste FERMÉE : jamais les crons
    d'ENVOI (notify-comebacks, send-digest — leçon verify-automation-state). */
export const TRIGGERABLE_CRONS = [
  'refresh-images',
  'scrape-comebacks',
  'recover-mvs',
  'aired-shows',
  'discover-channels',
  'scrape-youtube',
  'scrape-music-shows',
  'listen-links',
  'comeback-pages',
  'soloists',
  'backup',
  'discography',
  'apple-albums',
] as const
export type TriggerableCron = (typeof TRIGGERABLE_CRONS)[number]

/**
 * Endpoint cron → `scrape_log.source` correspondant. Sert à RETROUVER le run
 * déclenché par un bouton et à en afficher le résultat réel (retour Rudy
 * 2026-08-21 : « quoi que je fasse, ça change rien » — le bouton annonçait
 * « Lancé ✓ » même quand l'API refusait, faute de boucle de retour).
 */
export const CRON_LOG_SOURCE: Record<TriggerableCron, string> = {
  'refresh-images': 'refresh_images',
  'scrape-comebacks': 'kpopofficial',
  'recover-mvs': 'recover_mvs',
  'aired-shows': 'aired_shows',
  'discover-channels': 'channel_discovery',
  'scrape-youtube': 'youtube',
  'scrape-music-shows': 'music_shows',
  'listen-links': 'apple_music',
  'comeback-pages': 'release_pages',
  soloists: 'soloists',
  backup: 'backup',
  discography: 'discography',
  'apple-albums': 'apple_albums',
}

/**
 * Délai minimal entre deux déclenchements MANUELS du même cron, en minutes.
 *
 * Le 2026-08-20, cinq runs lancés à la main depuis cette page ont porté la
 * consommation YouTube à **11 889 units** — au-dessus des 10 000 gratuits.
 * Deux `discover-channels` à eux seuls en ont coûté 8 052, et le second a fini
 * en `search HTTP 429`. Le régime automatique, lui, tient à 13-20 % du quota :
 * ce ne sont pas les crons qui débordent, c'est de pouvoir les rejouer d'un
 * clic sans rien qui s'y oppose.
 *
 * Les valeurs suivent le COÛT, pas la durée : `discover-channels` paie 200
 * units par groupe (search.list), les autres 1 à 4.
 */
export const REMEDY_COOLDOWN_MIN: Record<TriggerableCron, number> = {
  'discover-channels': 360, // 200 units/groupe — c'est lui qui a fait sauter le quota
  'scrape-youtube': 120, // ~1 370 units par passage
  'refresh-images': 120, // environ deux minutes de téléchargements
  'recover-mvs': 60,
  'scrape-comebacks': 30,
  'aired-shows': 30,
  'scrape-music-shows': 30,
  'listen-links': 30,
  'comeback-pages': 30,
  soloists: 30,
  backup: 30,
  discography: 60, // serveur tenu par des bénévoles
  'apple-albums': 60,
}

/**
 * Que faire d'un problème de données ? La réponse décide où il s'affiche.
 * - `one_click` : un robot sait le réparer, un bouton le lance.
 * - `here` : ça se corrige à la main, dans l'administration.
 * - `auto` : rien à faire, ça se comble avec le temps.
 * - `code` : il faut toucher à la base ou au code ; la note parle au développeur.
 */
export type Remedy =
  | { kind: 'auto'; note: string }
  | { kind: 'one_click'; note: string; cron: TriggerableCron }
  | { kind: 'here'; note: string; href: '/admin' | '/admin/content'; linkLabel: string }
  | { kind: 'code'; note: string }

const FIX_CONTENT = { kind: 'here', href: '/admin/content', linkLabel: 'Ouvrir Contenu' } as const

export const REMEDIES: Record<string, Remedy> = {
  // ── Un robot sait faire ──────────────────────────────────────────────────
  dead_image_urls: {
    kind: 'one_click',
    note: 'Le robot Images les remplace.',
    cron: 'refresh-images',
  },
  thin_mv_catalogs: {
    kind: 'one_click',
    note: 'Le robot Clips manquants relit chaque artiste en deux ou trois jours. Certains groupes n’ont vraiment que peu de clips.',
    cron: 'recover-mvs',
  },
  debuted_without_mv: {
    kind: 'one_click',
    note: 'Leur clip est souvent sur la chaîne du label : le robot Clips manquants le cherche là.',
    cron: 'recover-mvs',
  },
  episodes_unnumbered: {
    kind: 'one_click',
    note: 'Le robot relit les chaînes des émissions et Wikipédia. Un spécial n’a parfois pas de numéro.',
    cron: 'aired-shows',
  },
  episode_numbering_conflicts: {
    kind: 'one_click',
    note: 'Le robot réécrit le numéro d’après Wikipédia.',
    cron: 'aired-shows',
  },
  episodes_missing: {
    kind: 'one_click',
    note: 'Le robot reconstruit l’épisode à partir des vidéos du diffuseur.',
    cron: 'aired-shows',
  },
  episodes_missing_stages: {
    kind: 'one_click',
    note: 'Le robot cherche les vidéos par date de diffusion. Toutes les émissions ne les publient pas toutes.',
    cron: 'aired-shows',
  },
  placeholder_titles: {
    kind: 'one_click',
    note: 'Le label n’a pas encore dévoilé le titre. Le robot le prend dès qu’il paraît.',
    cron: 'scrape-comebacks',
  },
  misplaced_pages: {
    kind: 'one_click',
    note: 'Le robot la déplace dans le groupe où il chante aujourd’hui.',
    cron: 'scrape-comebacks',
  },
  wrong_disc_links: {
    kind: 'one_click',
    note: 'Le robot Discographies prend la nouvelle page.',
    cron: 'apple-albums',
  },
  discs_without_spotify: {
    kind: 'one_click',
    note: 'Ni MusicBrainz ni Kpop Wiki ne connaissent leur page. L’ajouter chez eux la fait arriver ici, et profite à tout le monde.',
    cron: 'discography',
  },
  artists_without_discs: {
    kind: 'one_click',
    note: 'Le robot cherche leur page Apple Music, une vingtaine par jour. Il ne prend que celle dont un disque correspond à un clip connu.',
    cron: 'apple-albums',
  },
  unread_discographies: {
    kind: 'one_click',
    note: 'Chaque passage prend la suite du précédent.',
    cron: 'recover-mvs',
  },
  soloists_without_wiki_page: {
    kind: 'one_click',
    note: 'Le robot cherche la page par la date de naissance ou le compte Instagram : vérifier qu’au moins l’un des deux est sur sa fiche.',
    cron: 'recover-mvs',
  },
  stale_sources: {
    kind: 'one_click',
    note: 'Un passage du robot Clips dit si la chaîne est calme ou si elle a disparu.',
    cron: 'scrape-youtube',
  },

  // ── À la main, dans l'administration ─────────────────────────────────────
  lineup_unmatched_pending: {
    kind: 'here',
    note: 'À ajouter ou à écarter dans À faire.',
    href: '/admin',
    linkLabel: 'Ouvrir À faire',
  },
  unseen_by_visitors: {
    kind: 'here',
    note: 'Vérifié sur le vrai site, sans compte. Sans image, un artiste reste invisible : donne-lui-en une dans À faire. Les clips manquants, le robot les cherche chaque nuit.',
    href: '/admin',
    linkLabel: 'Ouvrir À faire',
  },
  members_without_photo: {
    ...FIX_CONTENT,
    note: 'Ni Fandom ni Wikimedia Commons n’ont leur portrait, le plus souvent parce que le groupe débute. Choisis une image dans Contenu, « Sans portrait » ; sinon, le robot Images retente chaque jour.',
  },
  members_wrong_photo: {
    kind: 'one_click',
    note: 'Le robot Images leur rend leur portrait, ou retire la photo s’il n’en trouve pas.',
    cron: 'refresh-images',
  },
  unfound_releases: {
    ...FIX_CONTENT,
    note: 'Reportée, ou annoncée deux fois : masque celle qui n’a pas eu lieu. Un disque sorti hors d’Apple Music peut rester.',
  },
  concerts_without_tickets: {
    ...FIX_CONTENT,
    note: 'Colle la page officielle dans « Concerts proches sans billets » : un lien vaut pour toute la tournée dans ce pays. Où la chercher : SCRAPING.md, « La billetterie ».',
  },
  oversized_photos: {
    ...FIX_CONTENT,
    note: 'Remets la photo depuis Contenu : elle sera réduite au passage.',
  },
  episodes_unconfirmed_lineup: {
    ...FIX_CONTENT,
    note: 'Soit l’artiste n’est finalement pas venu : masque le passage. Soit sa vidéo porte un autre nom.',
  },

  // ── Rien à faire ─────────────────────────────────────────────────────────
  thin_rookies: { kind: 'auto', note: 'Normal : leurs clips arrivent au fil des sorties.' },
  scrape_errors_recent: { kind: 'auto', note: 'Le robot réessaie à son prochain passage.' },
  empty_episodes: {
    kind: 'auto',
    note: 'Programme pas encore publié, ou émission annulée. Le robot repasse après la diffusion.',
  },

  // ── Séance de code ───────────────────────────────────────────────────────
  disputed_birthdays: {
    kind: 'code',
    note: 'Regarder une troisième source, puis corriger la date dans members. Si c’est le wiki qui se trompe, rien à faire.',
  },
  disputed_debuts: {
    kind: 'code',
    note: 'Regarder une troisième source, puis corriger debut_date dans groups : le calendrier fête cette date.',
  },
  predebut_incomplete: {
    kind: 'code',
    note: 'roster_watch relit la page Fandom chaque jour. Si le line-up est public ailleurs, l’ajouter dans members.',
  },
  discs_listed_twice: {
    kind: 'code',
    note: 'Apple le vend sous deux noms. La règle qui les réunit est dans `lib/discs/merge.ts`.',
  },
  members_listed_twice: {
    kind: 'code',
    note: 'Garder la fiche la plus complète, supprimer l’autre.',
  },
  solos_under_group: {
    kind: 'code',
    note: 'Déplacer la sortie chez l’artiste (group_id), ou la masquer s’il l’a déjà.',
  },
  filed_under_sub_unit: {
    kind: 'code',
    note: 'Déplacer la date chez son groupe (group_id), à son nom : « EXO-KASE – Waking Up The City ». Ou la masquer s’il l’a déjà.',
  },
  stages_of_others: {
    kind: 'code',
    note: 'Masquer le passage, et ajouter le titre au test de `namesSoloist`. Si c’est bien lui sous un autre nom : l’ajouter à name_aliases.',
  },
  cloudinary_down: {
    kind: 'code',
    note: 'Sa limite gratuite du mois est peut-être atteinte : cloudinary.com, « Usage ». En attendant, le site montre les images d’origine, plus lourdes.',
  },
  clips_of_namesakes: {
    kind: 'code',
    note: 'Supprimer le clip : il est d’une autre personne. Ajouter son titre au test de `isNamesake`.',
  },
  shared_names: {
    kind: 'code',
    note: 'Le retirer de `groups.name_aliases` chez le groupe. Entre deux solistes : chez les deux.',
  },
  groups_without_fans: {
    kind: 'code',
    note: 'Ajouter sa propre chaîne YouTube dans `sources` : celle de son label ne dit rien de lui. Si elle y est, voir `fansByGroup`.',
  },
  hidden_solo_clips: {
    kind: 'code',
    note: 'Passer mv_kind de member à main, ou masquer si ce n’est pas un clip.',
  },
  mv_title_rejected: {
    kind: 'code',
    note: 'Entrés avant le filtre actuel. Relire puis masquer : npx tsx scripts/audit-mv-titles.ts --hide',
  },
  vanished_groups: {
    kind: 'code',
    note: 'Souvent une séparation, chaîne supprimée comprise : vérifier la date, puis remplir `disbanded_on`.',
  },
  clumsy_song_names: {
    kind: 'code',
    note: 'Nouvelle façon d’écrire un titre YouTube : ajouter la règle dans song-title.ts, avec le vrai titre en test.',
  },
  spotify_link_mismatch: {
    kind: 'code',
    note: 'Sa fiche MusicBrainz n’est pas coréenne et n’a aucun de nos disques : vérifier l’artiste, puis corriger groups.links.',
  },
  links_to_another_site: {
    kind: 'code',
    note: 'Corriger groups.links. Si le site a changé d’adresse, l’ajouter à SITES dans musicbrainz.ts.',
  },
  oversized_orphans: {
    kind: 'code',
    note: 'Vérifier qu’aucune adresse ne pointe dessus, puis purger : reprocess --purge-orphans',
  },
  duplicate_person_candidates: {
    kind: 'code',
    note: 'Si c’est bien la même personne, relier les deux fiches par canonical_id. Jamais automatique.',
  },
  linked_strangers: {
    kind: 'code',
    note: 'Deux personnes du même nom : vider canonical_id chez l’une. Ou la même, avec une date fausse : la corriger.',
  },
  heavy_robots: {
    kind: 'code',
    note: 'Chercher une table entière relue dans une boucle. Gratuits par mois, pour tout le site : 5 Go chez Supabase, 4 heures de calcul chez Vercel.',
  },
  solo_without_soloist_member: {
    kind: 'code',
    note: 'Créer le membre position=Soloist (slug = celui du solo) et le relier par canonical_id.',
  },
  solo_extra_members: {
    kind: 'code',
    note: 'Presque toujours son groupe, importé à l’envers depuis MusicBrainz : à supprimer.',
  },
  members_without_slug: {
    kind: 'code',
    note: 'slug = {slug du groupe}-{nom de scène}. Sans lui, la personne n’a ni page ni résultat de recherche.',
  },
  member_sort_names: {
    kind: 'code',
    note: 'Comparer au roster Fandom, puis fusionner avec la fiche au nom de scène.',
  },
  groups_without_members: {
    kind: 'code',
    note: 'Un soliste créé comme groupe (corriger is_solo), ou un line-up à compléter.',
  },
  agency_wikitext_residue: {
    kind: 'code',
    note: 'Le wiki l’écrit d’une façon nouvelle : ajouter son cas dans `kpop-wiki/profile.ts`.',
  },
  group_meta_coverage: {
    kind: 'auto',
    note: 'Le robot relit le wiki chaque jour : il n’en donne pas, ou plus.',
  },
  push_loop_dead: {
    kind: 'code',
    note: 'Des alertes partaient encore et plus personne n’est abonné : vérifier push_subscriptions et les clés VAPID.',
  },
  server_errors_24h: {
    kind: 'code',
    note: 'Détail dans la table error_log.',
  },
}
