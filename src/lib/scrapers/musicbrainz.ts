// Client MusicBrainz (ws/2) — enrichissement BEST-EFFORT des créations de
// groupes (Lot L 2026-07-17) : liens officiels (réseaux + streaming) et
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
    })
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
 * cas réel (round 2026-07-18) : le groupe eurodance italien « Antares » a
 * fourni 4 « membres » italiens au boys group k-pop ANTARES. Un `country`
 * présent et ≠ KR disqualifie ; absent → accepté (beaucoup d'artistes k-pop
 * n'ont pas le champ renseigné).
 */
export function pickArtistMatch(searchJson: unknown, wantedName: string): MbArtist | null {
  const isKorean = ({ country }: MbArtist) => !country || country === 'KR'
  return artistsNamed(searchJson, wantedName).find(isKorean) ?? null
}

export interface MbArtist {
  id: string
  name: string
  type: string
  country: string
}

/** Tous ceux qui portent ce nom : il y a deux QWER, et bien des NOMAD. */
export function artistsNamed(searchJson: unknown, wantedName: string): MbArtist[] {
  const artists = (obj(searchJson).artists as unknown[] | undefined) ?? []
  const wanted = normalize(wantedName)
  return artists.flatMap((raw) => {
    const a = obj(raw)
    const score = typeof a.score === 'number' ? a.score : 0
    if (score < 90) return []
    const name = str(a.name)
    const aliases = ((a.aliases as unknown[] | undefined) ?? []).map((al) => str(obj(al).name))
    const isNamed = [name, str(a['sort-name']), ...aliases].some((n) => normalize(n) === wanted)
    if (!isNamed) return []
    return [{ id: str(a.id), name, type: str(a.type), country: str(a.country) }]
  })
}

/** Domaine → clé `groups.links` supportée par LinksBar. Ordre = priorité. */
const DOMAIN_TO_KEY: [RegExp, string][] = [
  [/open\.spotify\.com/, 'spotify'],
  [/music\.apple\.com/, 'apple_music'],
  [/music\.youtube\.com/, 'youtube_music'],
  [/(www\.)?deezer\.com/, 'deezer'],
  [/(listen\.)?tidal\.com/, 'tidal'],
  [/soundcloud\.com/, 'soundcloud'],
  [/(www\.)?youtube\.com/, 'youtube'],
  [/instagram\.com/, 'instagram'],
  [/(twitter|x)\.com/, 'twitter'],
  [/tiktok\.com/, 'tiktok'],
  [/weverse\.io/, 'weverse'],
  [/facebook\.com/, 'facebook'],
  [/weibo\.com/, 'weibo'],
]

/** url-rels → Record<clé links, url> (première URL par clé — MB liste des doublons régionaux). */
export function extractLinks(artistJson: unknown): Record<string, string> {
  const links: Record<string, string> = {}
  const rels = (obj(artistJson).relations as unknown[] | undefined) ?? []
  for (const raw of rels) {
    const r = obj(raw)
    if (str(r['target-type']) !== 'url') continue
    const url = str(obj(r.url).resource)
    if (!url) continue
    for (const [re, key] of DOMAIN_TO_KEY) {
      if (re.test(url) && !links[key]) links[key] = url
    }
  }
  return links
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
 * Recherche + lookup complet d'un artiste par nom. null si aucun match
 * CONFIANT (score ≥ 90 + nom normalisé égal) — on n'enrichit jamais sur un
 * match ambigu. Les erreurs réseau REMONTENT (l'appelant les met en stepErrors).
 */
export async function fetchMbEnrichment(name: string): Promise<MbEnrichment | null> {
  const search = await mbFetch(
    `/artist?query=artist:${encodeURIComponent(`"${name}"`)}&fmt=json&limit=5`,
  )
  const match = pickArtistMatch(search, name)
  if (!match) return null

  const artist = await mbFetch(`/artist/${match.id}?inc=url-rels+artist-rels&fmt=json`)
  const links = extractLinks(artist)

  const members: MbPerson[] = []
  for (const ref of extractCurrentMembers(artist).slice(0, MAX_MEMBER_LOOKUPS)) {
    try {
      members.push(parsePerson(await mbFetch(`/artist/${ref.artistId}?fmt=json`)))
    } catch {
      // Un membre qui échoue ne condamne pas les autres.
    }
  }
  return { links, members }
}
