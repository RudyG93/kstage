// Client MusicBrainz (ws/2) — enrichissement BEST-EFFORT des créations de
// groupes : liens officiels (réseaux + streaming) et
// membres/birthdays. Règles d'usage MB : User-Agent identifiant obligatoire,
// ≤ 1 req/s → mbFetch sérialise avec un throttle.
//
// Réalités des données (vérifiées sur aespa, 2026-07-17) : les membres des
// groupes k-pop y sont souvent nommés en HANGUL (카리나) avec le romanisé en
// `sort-name` (KARINA) — le matching passe par les deux ; le birthday est le
// `life-span.begin` du record Person du membre (fetch séparé par membre).

import { normalize } from '@/lib/scrapers/group-match'
import { USER_AGENT } from '@/lib/user-agent'

const MB_API = 'https://musicbrainz.org/ws/2'
const THROTTLE_MS = 1100
/** Au-delà, on renonce aux birthdays plutôt que de bloquer la création. */
const MAX_MEMBER_LOOKUPS = 12

/**
 * Aux heures chargées, leur serveur refuse une demande sur trois, au hasard, et dit de
 * revenir une seconde plus tard (`Retry-After: 1`, `x-ratelimit-zone: global`, mesuré le
 * 2026-12-27). Notre rythme respecte déjà cette seconde : attendre plus n'aide personne.
 */
const BUSY_RETRIES = 8

let lastFetchAt = 0
/** `null` : MusicBrainz ne connaît pas cette adresse. */
export async function mbFetch(path: string): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    const wait = lastFetchAt + THROTTLE_MS - Date.now()
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    lastFetchAt = Date.now()
    const res = await fetch(`${MB_API}${path}`, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(20_000),
    }).catch((error: unknown) => {
      // Une réponse perdue en route ne vaut pas un passage entier.
      if (attempt >= 2) throw error
      return null
    })
    if (!res) continue
    if (res.status === 404) return null
    if (res.status === 503 && attempt < BUSY_RETRIES) continue
    if (!res.ok) throw new Error(`musicbrainz ${res.status} on ${path}`)
    return res.json()
  }
}

// ——— Parsers purs (testés sur des réponses réelles trimées) ————————————————

type Json = Record<string, unknown>
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {})
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

/**
 * Match STRICT du résultat de recherche : score ≥ 90 ET nom normalisé égal ET
 * pays compatible Corée. Un homonyme étranger score 100 sur son propre nom —
 * cas réel : le groupe eurodance italien « Antares » a
 * fourni 4 « membres » italiens au boys group k-pop ANTARES. Un `country`
 * présent et ≠ KR disqualifie ; absent → accepté (beaucoup d'artistes k-pop
 * n'ont pas le champ renseigné).
 */
export function pickArtistMatch(searchJson: unknown, wantedName: string): MbArtist | null {
  const isKorean = ({ country }: MbArtist) => !country || country === 'KR'
  return artistsNamed(searchJson, [wantedName]).find(isKorean) ?? null
}

export interface MbArtist {
  id: string
  name: string
  type: string
  country: string
}

/** Tous ceux qui portent l'un de ces noms : il y a deux QWER, et bien des NOMAD. */
export function artistsNamed(
  searchJson: unknown,
  wantedNames: readonly string[],
  minScore = 90,
): MbArtist[] {
  const artists = (obj(searchJson).artists as unknown[] | undefined) ?? []
  const wanted = new Set(wantedNames.map(normalize).filter(Boolean))
  return artists.flatMap((raw) => {
    const a = obj(raw)
    const score = typeof a.score === 'number' ? a.score : 0
    if (score < minScore) return []
    const name = str(a.name)
    const aliases = ((a.aliases as unknown[] | undefined) ?? []).map((al) => str(obj(al).name))
    const isNamed = [name, str(a['sort-name']), ...aliases].some((n) => wanted.has(normalize(n)))
    if (!isNamed) return []
    return [{ id: str(a.id), name, type: str(a.type), country: str(a.country) }]
  })
}

/** Site → clé de `groups.links`. */
const SITES: Record<string, string> = {
  'open.spotify.com': 'spotify',
  'music.apple.com': 'apple_music',
  'music.youtube.com': 'youtube_music',
  'deezer.com': 'deezer',
  'tidal.com': 'tidal',
  'listen.tidal.com': 'tidal',
  'soundcloud.com': 'soundcloud',
  'youtube.com': 'youtube',
  'instagram.com': 'instagram',
  'twitter.com': 'twitter',
  'x.com': 'twitter',
  'tiktok.com': 'tiktok',
  'weverse.io': 'weverse',
  'facebook.com': 'facebook',
  'weibo.com': 'weibo',
  'weibo.cn': 'weibo',
}
export const LINK_KEYS: ReadonlySet<string> = new Set(Object.values(SITES))

/**
 * Le service d'une adresse, lu sur le nom du site entier : cherché n'importe où, « x.com »
 * se trouve aussi dans « kkbox.com », et YUTA avait KKBOX pour compte X.
 */
export function siteOf(url: string): string | null {
  if (!URL.canParse(url)) return null
  return SITES[new URL(url).hostname.replace(/^(www|m)\./, '')] ?? null
}

function urlsOf(artistJson: unknown): string[] {
  const rels = (obj(artistJson).relations as unknown[] | undefined) ?? []
  return rels.flatMap((raw) => {
    const r = obj(raw)
    return str(r['target-type']) === 'url' ? [str(obj(r.url).resource)] : []
  })
}

/** Ses liens, un par service : MusicBrainz liste des doublons régionaux. */
export function extractLinks(artistJson: unknown): Record<string, string> {
  const links: Record<string, string> = {}
  for (const url of urlsOf(artistJson)) {
    const key = siteOf(url)
    if (key && !links[key]) links[key] = url
  }
  return links
}

/** Un compte se compare sans casse, sans barre finale et sans paramètres. */
const account = (url: string) => new URL(url).pathname.toLowerCase().replace(/\/+$/, '')

/**
 * Est-ce bien lui ? Le nom ne suffit pas : TIMT, NATTY et AVION ont reçu les réseaux d'un
 * beatmaker japonais, d'un chanteur de reggae et d'un projet vaporwave du même nom, dont la
 * recherche ne donnait pas le pays. Il faut un compte en commun ; à défaut de compte à
 * comparer, une fiche qui dit « Corée ».
 */
function isSameAccount(
  artistJson: unknown,
  ours: Readonly<Record<string, string | undefined>>,
): boolean {
  const theirs = urlsOf(artistJson)
  let compared = false
  for (const key of ['youtube', 'instagram']) {
    const known = ours[key]
    if (!known || !URL.canParse(known)) continue
    const accounts = theirs
      .filter((url) => siteOf(url) === key)
      .map(account)
      // Une chaîne YouTube a deux adresses, son numéro et son nom : seul le numéro se compare.
      .filter((path) => key !== 'youtube' || path.startsWith('/channel/'))
    if (accounts.includes(account(known))) return true
    compared ||= accounts.length > 0
  }
  return !compared && obj(artistJson).country === 'KR'
}

export interface MbMemberRef {
  artistId: string
  /** Nom MB (souvent hangul). */
  name: string
}

/**
 * Relations « member of band » ACTUELLES (non terminées) du groupe.
 *
 * ⚠ La relation existe DANS LES DEUX SENS et MusicBrainz la sert des deux
 * côtés (vérifié le 2026-08-21) :
 *   - page d'un GROUPE   → direction `backward`, artist.type `Person` = ses MEMBRES
 *   - page d'une PERSONNE → direction `forward`, artist.type `Group`  = SES GROUPES
 * Sans filtre, la soliste Dayoung se voyait attribuer « WJSN CHOCOME » comme
 * membre — avec la date de FORMATION du sous-groupe (2020-09-23) en guise
 * d'anniversaire, et une page /artists/dayoung-wjsn-chocome à la clé.
 *
 * Double garde : direction backward ET entité qui n'est pas un ensemble.
 */
const ENSEMBLE_TYPES = new Set(['Group', 'Orchestra', 'Choir'])

export function extractCurrentMembers(artistJson: unknown): MbMemberRef[] {
  const rels = (obj(artistJson).relations as unknown[] | undefined) ?? []
  const out: MbMemberRef[] = []
  for (const raw of rels) {
    const r = obj(raw)
    if (str(r['target-type']) !== 'artist' || str(r.type) !== 'member of band') continue
    if (r.ended === true) continue
    // `forward` = « X est membre de ce groupe » lu depuis la page de X.
    if (str(r.direction) === 'forward') continue
    const a = obj(r.artist)
    // Un membre est une personne : jamais un groupe, un orchestre ou un chœur.
    if (ENSEMBLE_TYPES.has(str(a.type))) continue
    const id = str(a.id)
    if (id) out.push({ artistId: id, name: str(a.name) })
  }
  return out
}

export interface MbPerson {
  name: string
  sortName: string
  /** YYYY-MM-DD complet uniquement (une année seule n'est pas un birthday). */
  birthday: string | null
}

export function parsePerson(personJson: unknown): MbPerson {
  const p = obj(personJson)
  const begin = str(obj(p['life-span']).begin)
  // Pour un artiste virtuel, ce champ est son premier jour de scène : StelLive
  // fêtait des « anniversaires » de 2023.
  const born =
    /^\d{4}-\d{2}-\d{2}$/.test(begin) && Number(begin.slice(0, 4)) <= new Date().getFullYear() - 10
  return {
    name: str(p.name),
    sortName: str(p['sort-name']),
    birthday: born ? begin : null,
  }
}

// ——— Orchestration réseau ———————————————————————————————————————————————————

export interface MbEnrichment {
  links: Record<string, string>
  members: MbPerson[]
}

/**
 * Sa fiche, cherchée par son nom puis confirmée par ses comptes (`links`, ceux qu'on lui
 * connaît déjà). `null` sans certitude. Les erreurs réseau remontent à l'appelant.
 */
export async function fetchMbEnrichment(
  name: string,
  links: Readonly<Record<string, string | undefined>>,
): Promise<MbEnrichment | null> {
  const search = await mbFetch(
    `/artist?query=artist:${encodeURIComponent(`"${name}"`)}&fmt=json&limit=5`,
  )
  const match = pickArtistMatch(search, name)
  if (!match) return null

  const artist = await mbFetch(`/artist/${match.id}?inc=url-rels+artist-rels&fmt=json`)
  if (!isSameAccount(artist, links)) return null

  const members: MbPerson[] = []
  for (const ref of extractCurrentMembers(artist).slice(0, MAX_MEMBER_LOOKUPS)) {
    try {
      members.push(parsePerson(await mbFetch(`/artist/${ref.artistId}?fmt=json`)))
    } catch {
      // Un membre qui échoue ne condamne pas les autres.
    }
  }
  return { links: extractLinks(artist), members }
}
