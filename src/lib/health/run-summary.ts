type Json = Record<string, unknown>

const record = (value: unknown): Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : {}
const count = (value: unknown): number =>
  typeof value === 'number' ? value : Array.isArray(value) ? value.length : 0

/** « 3 clips », ou rien quand il n'y en a pas. */
const some = (n: number, one: string, many = `${one}s`) =>
  n > 0 ? [`${n} ${n > 1 ? many : one}`] : []

/** Ce que chaque robot a rapporté, tiré de son compte rendu (`scrape_log.details`). */
const SUMMARIES: Record<string, (d: Json) => string[]> = {
  youtube: (d) => {
    const inserted = Object.values(record(d.results)).reduce<number>(
      (total, result) => total + count(record(result).inserted),
      0,
    )
    return [
      ...some(inserted, 'nouveau clip', 'nouveaux clips'),
      ...some(count(record(d.teasers).inserted), 'sortie annoncée', 'sorties annoncées'),
      ...some(count(d.labelChannels), 'chaîne d’agence reliée', 'chaînes d’agence reliées'),
      ...some(count(d.ownChannels), 'chaîne d’artiste reliée', 'chaînes d’artistes reliées'),
      ...some(count(d.failedSources), 'chaîne illisible', 'chaînes illisibles'),
      ...(d.quotaExhausted === true ? ['quota YouTube épuisé'] : []),
    ]
  },
  recover_mvs: (d) => [
    ...some(count(d.inserted), 'clip retrouvé', 'clips retrouvés'),
    ...some(count(record(d.dead).gone), 'clip supprimé de YouTube', 'clips supprimés de YouTube'),
    ...some(count(record(d.dead).back), 'clip revenu', 'clips revenus'),
    ...some(
      count(record(d.dead).stages),
      'vidéo de passage supprimée',
      'vidéos de passages supprimées',
    ),
    ...some(count(d.scanned), 'artiste relu', 'artistes relus'),
    ...some(count(d.refused), 'clip écarté', 'clips écartés'),
  ],
  refresh_images: (d) => {
    const photos = record(d.photos)
    const images = record(d.images)
    const portraits = record(d.portraits)
    const added = count(photos.updated) + count(portraits.found) + count(portraits.copied)
    return [
      ...some(added, 'photo ajoutée', 'photos ajoutées'),
      ...some(count(portraits.cleared), 'fausse photo retirée', 'fausses photos retirées'),
      ...some(
        count(images.updated) + count(record(d.banners).avatars),
        'image de groupe',
        'images de groupes',
      ),
      ...some(count(record(d.banners).updated), 'bandeau', 'bandeaux'),
      ...some(count(photos.misses), 'photo introuvable', 'photos introuvables'),
      ...(count(photos.refused) > 0 ? ['Fandom refuse de donner ses photos'] : []),
      ...some(count(images.without), 'artiste sans image', 'artistes sans image'),
    ]
  },
  apple_music: (d) => [
    ...some(count(d.found), 'disque relié', 'disques reliés'),
    ...some(count(d.missing), 'disque introuvable', 'disques introuvables'),
  ],
  wiki_discs: (d) => [
    ...some(count(d.added), 'page Spotify trouvée', 'pages Spotify trouvées'),
    ...some(count(d.removed), 'page retirée', 'pages retirées'),
  ],
  release_pages: (d) => [
    ...some(count(d.inserted), 'sortie ajoutée', 'sorties ajoutées'),
    ...some(count(d.moved), 'date corrigée', 'dates corrigées'),
    ...some(count(d.added), 'page complétée', 'pages complétées'),
    ...some(count(d.renamed), 'nom trouvé', 'noms trouvés'),
    ...some(count(d.clips), 'clip'),
    ...some(count(d.stages), 'passage identifié', 'passages identifiés'),
  ],
  soloists: (d) => [
    ...some(count(d.created), 'page créée', 'pages créées'),
    ...some(count(d.waiting), 'soliste en attente', 'solistes en attente'),
    ...some(count(d.clips), 'clip'),
  ],
  aired_shows: (d) => {
    const authority = record(d.authority)
    const numbers =
      count(d.numbers_filled) +
      count(d.numbers_synced) +
      count(authority.filled) +
      count(authority.corrected)
    return [
      ...some(count(d.episodes_created), 'épisode'),
      ...some(count(d.events_created), 'passage'),
      ...some(count(d.stages_linked), 'vidéo'),
      ...some(numbers, 'numéro d’épisode', 'numéros d’épisode'),
    ]
  },
  music_shows: (d) => [
    ...some(count(d.created), 'passage annoncé', 'passages annoncés'),
    ...some(count(d.errors), 'site illisible', 'sites illisibles'),
  ],
  channel_discovery: (d) => some(count(d.seeded), 'chaîne trouvée', 'chaînes trouvées'),
  fandom_debuts: (d) => [
    ...some(count(d.created), 'groupe ajouté', 'groupes ajoutés'),
    ...some(count(d.pending), 'groupe à trier', 'groupes à trier'),
    ...some(count(record(d.lineup).recognized), 'nom reconnu', 'noms reconnus'),
  ],
  roster_watch: (d) => some(count(d.added), 'membre ajouté', 'membres ajoutés'),
  prominence: (d) => [
    ...some(count(d.raised), 'artiste au premier plan', 'artistes au premier plan'),
    ...some(count(d.lowered), 'artiste discret', 'artistes discrets'),
    ...some(count(d.trusted), 'artiste confirmé', 'artistes confirmés'),
  ],
  group_status: (d) => [
    ...some(count(d.disbanded), 'séparation', 'séparations'),
    ...some(count(d.reformed), 'retour', 'retours'),
    ...some(count(d.paused), 'pause', 'pauses'),
    ...some(count(d.resumed), 'reprise', 'reprises'),
    ...some(count(d.left), 'départ', 'départs'),
    ...some(count(d.joined), 'arrivée', 'arrivées'),
    ...some(count(d.renamed), 'nom changé', 'noms changés'),
    ...some(count(d.linked), 'fiche rattachée', 'fiches rattachées'),
    ...some(count(d.unknown), 'membre à rapprocher', 'membres à rapprocher'),
    ...some(count(d.born), 'date de naissance trouvée', 'dates de naissance trouvées'),
    ...some(count(d.disputed), 'date de naissance à vérifier', 'dates de naissance à vérifier'),
    ...some(count(d.disputedDebuts), 'date de débuts à vérifier', 'dates de débuts à vérifier'),
    ...some(count(d.agencies), 'agence changée', 'agences changées'),
    ...some(count(d.fandoms), 'nom de fandom appris', 'noms de fandom appris'),
    ...some(count(d.accounts), 'artiste aux liens corrigés', 'artistes aux liens corrigés'),
    ...some(count(d.completed), 'fiche de membre complétée', 'fiches de membres complétées'),
  ],
  discography: (d) => [
    ...some(count(d.read), 'artiste relu', 'artistes relus'),
    ...some(count(d.added), 'disque relié', 'disques reliés'),
    ...some(count(d.linked), 'artiste avec de nouveaux liens', 'artistes avec de nouveaux liens'),
    ...some(count(d.unknown), 'artiste introuvable', 'artistes introuvables'),
    ...some(count(d.doubtful), 'lien Spotify à revoir', 'liens Spotify à revoir'),
  ],
  apple_albums: (d) => [
    ...some(count(d.read), 'artiste relu', 'artistes relus'),
    ...some(count(d.added), 'nouveau disque', 'nouveaux disques'),
    ...some(count(d.linked), 'page Apple Music trouvée', 'pages Apple Music trouvées'),
    ...some(count(d.mismatched), 'nom à vérifier', 'noms à vérifier'),
  ],
  backup: (d) => [
    ...some(count(record(d.rows).events), 'événement copié', 'événements copiés'),
    ...(count(d.bytes) > 0 ? [`${(count(d.bytes) / 1e6).toFixed(1).replace('.', ',')} Mo`] : []),
    ...some(count(d.kept), 'sauvegarde gardée', 'sauvegardes gardées'),
    ...(d.elsewhere === true ? ['copiée aussi sur Cloudinary'] : []),
  ],
  notify_comebacks: (d) => some(count(d.sent), 'alerte envoyée', 'alertes envoyées'),
  send_digest: (d) => some(count(d.sent), 'résumé envoyé', 'résumés envoyés'),
}
const releases = (d: Json) => some(count(d.inserted), 'sortie ajoutée', 'sorties ajoutées')
SUMMARIES.kpopofficial = releases
SUMMARIES.wikipedia = releases
SUMMARIES.kpop_wiki_concerts = (d) => some(count(d.inserted), 'concert')
SUMMARIES.kopis = (d) => [
  ...some(count(d.inserted), 'concert'),
  ...some(count(d.tickets), 'page de billets', 'pages de billets'),
  ...some(count(d.hidden), 'concert annulé', 'concerts annulés'),
  ...some(count(d.doubtful), 'nom à vérifier', 'noms à vérifier'),
]

/** Un passage en une ligne : ce qu'il a rapporté, ou « rien de nouveau ». */
export function summarizeRun(
  source: string,
  status: string,
  details: unknown,
  errorMsg: string | null,
): string {
  const parts = SUMMARIES[source]?.(record(details)) ?? []
  if (errorMsg) parts.push(`erreur : ${errorMsg.slice(0, 140)}`)
  else if (status === 'error') parts.push('échec')
  return parts.join(' · ') || 'rien de nouveau'
}
