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
  'backup',
  'discography',
  'apple-albums',
  'spotify-pages',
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
  backup: 'backup',
  discography: 'discography',
  'apple-albums': 'apple_albums',
  'spotify-pages': 'spotify_pages',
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
  'refresh-images': 120, // Spotify coupe à ~500 appels / 24 h
  'recover-mvs': 60,
  'scrape-comebacks': 30,
  'aired-shows': 30,
  'scrape-music-shows': 30,
  'listen-links': 30,
  backup: 30,
  discography: 60, // serveur tenu par des bénévoles
  'apple-albums': 60,
  'spotify-pages': 60,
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
    note: 'Le robot Clips manquants en traite 20 par passage. Certains groupes n’ont vraiment que peu de clips.',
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
  wrong_disc_links: {
    kind: 'one_click',
    note: 'Page Apple Music disparue : le robot Discographies prend la nouvelle. Lien Spotify : le robot Pages Spotify relit chaque artiste tous les trente jours.',
    cron: 'apple-albums',
  },
  discs_without_spotify: {
    kind: 'one_click',
    note: 'Le robot demande les pages à Spotify, les artistes les plus suivis d’abord. Certains disques n’y sont pas.',
    cron: 'spotify-pages',
  },
  artists_without_discs: {
    kind: 'one_click',
    note: 'Le robot cherche leur page Apple Music, une vingtaine par jour. Il ne prend que celle dont un disque correspond à un clip connu.',
    cron: 'apple-albums',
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
  people_hidden_by_solo: {
    kind: 'here',
    note: 'Donne une image à la fiche solo, dans « Ajoutés, mais invisibles » : la personne revient aussitôt.',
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
    note: 'Corriger groups.links, ou ajouter le nom localisé à groups.name_aliases. Rien n’est écrit tant que les noms ne concordent pas.',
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
    note: 'Relire l’infobox Fandom avec parseAgency.',
  },
  group_meta_coverage: {
    kind: 'code',
    note: 'Compléter groups.agency depuis l’infobox Fandom.',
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
