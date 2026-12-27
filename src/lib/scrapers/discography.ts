import { albumTitle, isVariant } from '@/lib/discs/album-title'
import {
  DISC_KINDS,
  daysApart,
  sameTitle,
  withoutPromoSingles,
  type DiscKind,
  type ListedDisc,
} from '@/lib/discs/merge'
import { creditOf } from '@/lib/events/listen'
import { displaySongTitle } from '@/lib/events/title'
import { parseSpotifyArtistId } from '@/lib/spotify'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'
import { USER_AGENT } from '@/lib/user-agent'
import type { Json } from '@/types/database'
import { normalize } from './group-match'
import { byInterest } from './interest'
import { artistsNamed, extractLinks, mbFetch } from './musicbrainz'

// Les disques d'un artiste chez MusicBrainz, une base libre tenue par ses lecteurs, pour
// l'adresse de chacun chez Spotify. La discographie, elle, vient d'Apple Music
// (`apple-albums.ts`) : ici, il manque de gros albums.

/** Le cron s'arrête à 300 secondes ; la suite attend le passage suivant. */
const TIME_BUDGET_MS = 230_000
const PAGE = 100
/** Plusieurs passages par jour, tant qu'il reste des artistes ; chacun une fois par semaine. */
const REST_DAYS = 7
/** Trois artistes de suite sans réponse : leur serveur est débordé, on n'insiste pas. */
const MAX_FAILURES = 3

export interface Disc extends ListedDisc {
  kind: DiscKind
}

type Fields = Record<string, unknown>
const obj = (v: unknown): Fields => (v && typeof v === 'object' ? (v as Fields) : {})
const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** L'édition mondiale d'abord : c'est celle que le visiteur pourra ouvrir. */
const EDITIONS = ['XW', 'KR', 'JP']
const editionRank = (release: unknown) => {
  const rank = EDITIONS.indexOf(str(obj(release).country))
  return rank < 0 ? EDITIONS.length : rank
}

/** « 2021-05 » se range au premier du mois ; sans année, le disque n'a pas de place. */
export function fullDate(date: string): string | null {
  const [, year, month = '01', day = '01'] = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(date) ?? []
  return year ? `${year}-${month}-${day}` : null
}

/** Remix, live, bande originale : pas un disque de l'artiste. Une compilation, si. */
const isOwnWork = (types: unknown[]) => types.every((type) => type === 'Compilation')

/** Une ligne par disque : MusicBrainz en a une par édition, et par pays. */
export function parseDiscs(
  releases: readonly unknown[],
  today = new Date().toISOString().slice(0, 10),
): Disc[] {
  const discs = new Map<string, Disc>()
  /** Ceux dont on connaît le jour : une fiche sans jour est souvent un brouillon. */
  const dated = new Set<string>()
  for (const raw of releases.toSorted((a, b) => editionRank(a) - editionRank(b))) {
    const release = obj(raw)
    const work = obj(release['release-group'])
    const kind = DISC_KINDS.find((k) => k === str(work['primary-type']).toLowerCase())
    const released_on = fullDate(str(work['first-release-date']))
    const onlineOn = /^\d{4}-\d{2}-\d{2}$/.exec(str(release.date))?.[0]
    const mbid = str(work.id)
    if (!mbid || !kind || !released_on || !isOwnWork(list(work['secondary-types']))) continue

    const disc: Disc = discs.get(mbid) ?? {
      mbid,
      title: str(work.title),
      kind,
      released_on,
      spotify_id: null,
      apple_music_id: null,
    }
    const isLinked = disc.spotify_id !== null || disc.apple_music_id !== null
    for (const relation of list(release.relations).map(obj)) {
      // « ended » : la page n'existe plus.
      if (relation.ended === true) continue
      const url = str(obj(relation.url).resource)
      disc.spotify_id ??= /open\.spotify\.com\/album\/([A-Za-z0-9]{22})/.exec(url)?.[1] ?? null
      const apple = /music\.apple\.com\/[a-z]{2}\/album\/(?:[^/?]+\/)?(\d+)/.exec(url)?.[1]
      disc.apple_music_id ??= apple ? Number(apple) : null
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(str(work['first-release-date']))) dated.add(mbid)
    // La première date connue est parfois inventée (« 2023-01-01 ») : celle de l'édition
    // en ligne est la bonne.
    if (!isLinked && onlineOn && (disc.spotify_id || disc.apple_music_id)) {
      disc.released_on = onlineOn
    }
    discs.set(mbid, disc)
  }
  const listed = [...discs.values()].filter((disc) => {
    const isReachable = disc.spotify_id !== null || disc.apple_music_id !== null
    // Un album dont personne n'a noté l'adresse reste un album : sans lui, il manquait
    // « NEVER SAY NEVER » à ZEROBASEONE. Un single sans adresse n'est souvent qu'une promo.
    return (
      disc.released_on <= today && (isReachable || (disc.kind !== 'single' && dated.has(disc.mbid)))
    )
  })
  return withoutPromoSingles(listed).sort((a, b) => b.released_on.localeCompare(a.released_on))
}

/** Un clip ou une sortie qu'on connaît déjà : son titre et son jour. */
export interface KnownSong {
  title: string
  day: string
}

/**
 * Un nom ne prouve rien : des NOMAD, il y en a partout. C'est bien lui si l'un de ses
 * disques porte le titre d'un clip qu'on a déjà, et qu'il est sorti dans les mêmes jours.
 */
export function isSameArtist(songs: readonly KnownSong[], releases: readonly unknown[]): boolean {
  return releases.some((raw) => {
    const { title, date } = obj(raw)
    const day = str(date)
    const name = str(title)
    if (normalize(name).length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
    return songs.some((song) => sameTitle(song, { title: name }) && daysApart(song.day, day) <= 14)
  })
}

/** Ce que Spotify dit d'une page : son titre, `null` si elle n'existe plus, rien s'il se tait. */
export type SpotifyTitle = (albumId: string) => Promise<string | null | undefined>
const spotifyTitle: SpotifyTitle = async (albumId) => {
  const page = encodeURIComponent(`https://open.spotify.com/album/${albumId}`)
  try {
    const res = await fetch(`https://open.spotify.com/oembed?url=${page}`, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(10_000),
    })
    if (res.status === 400 || res.status === 404) return null
    return res.ok ? str(obj(await res.json()).title) || undefined : undefined
  } catch {
    return undefined
  }
}

const PAGES_AT_ONCE = 4

/**
 * Chaque page Spotify, relue chez Spotify. MusicBrainz range une réédition avec
 * l'original : sa page « XOXO » est la Repackage. Le bon titre est celui de la page.
 */
export async function confirmPages(discs: readonly Disc[], titleOf: SpotifyTitle): Promise<Disc[]> {
  const confirmed: Disc[] = []
  for (let i = 0; i < discs.length; i += PAGES_AT_ONCE) {
    const some = discs.slice(i, i + PAGES_AT_ONCE).map(async (disc) => {
      const name = disc.spotify_id ? await titleOf(disc.spotify_id) : undefined
      if (name === undefined) return disc
      if (name === null || isVariant(name)) return { ...disc, spotify_id: null }
      return { ...disc, title: albumTitle(name) }
    })
    confirmed.push(...(await Promise.all(some)))
  }
  return confirmed
}

type Read = typeof mbFetch
type Links = Record<string, string>

async function readReleases(artist: string, read: Read): Promise<unknown[]> {
  const releases: unknown[] = []
  for (;;) {
    const answer = await read(
      `/release?artist=${artist}&inc=url-rels+release-groups&status=official&type=album|ep|single&limit=${PAGE}&offset=${releases.length}&fmt=json`,
    )
    // Sans réponse, on ne sait rien : surtout ne pas conclure « aucun disque ».
    if (!answer) throw new Error('fiche disparue de MusicBrainz')
    const page = obj(answer)
    const rows = list(page.releases)
    releases.push(...rows)
    if (rows.length === 0 || releases.length >= Number(page['release-count'] ?? 0)) return releases
  }
}

interface Group {
  id: string
  name: string
  links: Links
  mbid: string | null
}

/** Ils acceptent cent adresses par demande ; la moitié garde une adresse raisonnable. */
const URLS_PER_READ = 50

/** Un artiste chez eux ; `isKorean` quand sa fiche le dit. */
interface Found {
  mbid: string
  isKorean: boolean
}

/** Par leur lien Spotify, cinquante artistes à la fois. */
async function artistsBySpotify(groups: readonly Group[], read: Read): Promise<Map<string, Found>> {
  const ids = groups.flatMap((group) => parseSpotifyArtistId(group.links.spotify) ?? [])
  const found = new Map<string, Found>()
  for (let i = 0; i < ids.length; i += URLS_PER_READ) {
    const resources = ids
      .slice(i, i + URLS_PER_READ)
      .map((id) => `resource=${encodeURIComponent(`https://open.spotify.com/artist/${id}`)}`)
    const page = obj(await read(`/url?${resources.join('&')}&inc=artist-rels&fmt=json`))
    // Une seule adresse : la réponse n'est pas une liste, c'est l'adresse elle-même.
    for (const url of page.resource ? [page] : list(page.urls).map(obj)) {
      const [relation] = list(url.relations).map(obj)
      const spotifyId = parseSpotifyArtistId(str(url.resource))
      const { id, country } = obj(relation?.artist)
      const mbid = str(id)
      if (spotifyId && mbid) found.set(spotifyId, { mbid, isKorean: country === 'KR' })
    }
  }
  return found
}

/**
 * Dans l'ordre où l'on veut les voir : jamais lus d'abord, les plus suivis sur KStage
 * puis les plus connus sur YouTube ; ensuite, ceux qui attendent depuis le plus longtemps.
 */
async function groupsToRead(supabase: ServiceClient): Promise<Group[]> {
  const [groups, interest] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('groups')
        .select('id, name, links, mbid, discs_checked_at')
        .not('image_url', 'is', null)
        // Une sous-unité de tripleS sort tout sous le nom de son groupe.
        .is('part_of', null)
        .order('id')
        .range(from, to),
    ),
    byInterest(supabase),
  ])
  const recent = new Date(Date.now() - REST_DAYS * 86_400_000).toISOString()
  return groups
    .filter(({ discs_checked_at }) => !discs_checked_at || discs_checked_at < recent)
    .toSorted(
      (a, b) =>
        (a.discs_checked_at ?? '').localeCompare(b.discs_checked_at ?? '') || interest(a, b),
    )
    .map((group) => ({ ...group, links: (group.links ?? {}) as Links }))
}

/** À défaut de lien, par son nom, avec un disque pour preuve. */
async function artistByName(
  group: Group,
  songs: readonly KnownSong[],
  read: Read,
): Promise<string | null> {
  if (songs.length === 0) return null
  const query = encodeURIComponent(`"${group.name}"`)
  const found = await read(`/artist?query=artist:${query}&limit=5&fmt=json`)
  for (const { id } of artistsNamed(found, group.name).slice(0, 3)) {
    if (await sangOurs(id, songs, read)) return id
  }
  return null
}

async function sangOurs(mbid: string, songs: readonly KnownSong[], read: Read): Promise<boolean> {
  const page = obj(await read(`/release?artist=${mbid}&status=official&limit=${PAGE}&fmt=json`))
  return isSameArtist(songs, list(page.releases))
}

export async function knownSongs(
  supabase: ServiceClient,
  group: { id: string; name: string },
): Promise<KnownSong[]> {
  const { data, error } = await supabase
    .from('events')
    .select('type, title, start_at')
    .eq('group_id', group.id)
    .in('type', ['mv', 'release'])
    .eq('hidden', false)
    .limit(200)
  if (error) throw error
  return data.map(({ type, title, start_at }) => ({
    title:
      type === 'mv'
        ? displaySongTitle(title, group.name)
        : creditOf({ title, groupName: group.name }).album,
    day: start_at.slice(0, 10),
  }))
}

export interface DiscographyResult {
  /** Artistes lus. */
  read: number
  /** Disques nouveaux. */
  added: string[]
  removed: number
  /** Liens d'écoute ou de réseaux trouvés au passage. */
  linked: string[]
  unknown: string[]
  /** Leur lien Spotify semble mener à un autre artiste. */
  doubtful: string[]
  error: string | null
}

/** Relit les disques des artistes qui attendent depuis le plus longtemps. */
export async function refreshDiscographies(
  supabase: ServiceClient,
  {
    read = mbFetch,
    titleOf = spotifyTitle,
    budgetMs = TIME_BUDGET_MS,
  }: { read?: Read; titleOf?: SpotifyTitle; budgetMs?: number } = {},
): Promise<DiscographyResult> {
  const groups = await groupsToRead(supabase)
  const result: DiscographyResult = {
    read: 0,
    added: [],
    removed: 0,
    linked: [],
    unknown: [],
    doubtful: [],
    error: null,
  }
  const startedAt = Date.now()
  const bySpotify = await artistsBySpotify(
    groups.filter((group) => !group.mbid),
    read,
  )
  let failures = 0
  for (const group of groups) {
    if (Date.now() - startedAt > budgetMs) break
    try {
      const known = bySpotify.get(parseSpotifyArtistId(group.links.spotify) ?? '') ?? null
      await refreshOne(supabase, group, known, { read, titleOf }, result)
      failures = 0
    } catch (e) {
      result.error = `${group.name} : ${e instanceof Error ? e.message : String(e)}`
      if (++failures >= MAX_FAILURES) break
    }
  }
  return result
}

async function refreshOne(
  supabase: ServiceClient,
  group: Group,
  bySpotify: Found | null,
  { read, titleOf }: { read: Read; titleOf: SpotifyTitle },
  result: DiscographyResult,
): Promise<void> {
  let mbid = group.mbid ?? (bySpotify?.isKorean ? bySpotify.mbid : null)
  if (!mbid) {
    // Notre lien peut être celui d'un homonyme : « Puzzle » menait à un Américain, « A.C.E »
    // à un duo japonais. Une fiche qui n'est pas coréenne doit porter l'un de nos disques.
    const songs = await knownSongs(supabase, group)
    if (bySpotify) {
      if (await sangOurs(bySpotify.mbid, songs, read)) mbid = bySpotify.mbid
      else result.doubtful.push(group.name)
    }
    mbid ??= await artistByName(group, songs, read)
  }
  const checked: { discs_checked_at: string; mbid?: string; links?: Json } = {
    discs_checked_at: new Date().toISOString(),
  }

  if (!mbid) result.unknown.push(group.name)
  else {
    if (!group.mbid) checked.mbid = mbid
    // Sans lien Spotify, il lui en manque sans doute d'autres : sa fiche les a.
    if (!group.mbid && !bySpotify) {
      const known = extractLinks(await read(`/artist/${mbid}?inc=url-rels&fmt=json`))
      const missing = Object.keys(known).filter((key) => !group.links[key])
      if (missing.length > 0) {
        // Un lien déjà choisi n'est jamais remplacé.
        checked.links = { ...known, ...group.links }
        result.linked.push(`${group.name} : ${missing.join(', ')}`)
      }
    }
    const discs = await confirmPages(parseDiscs(await readReleases(mbid, read)), titleOf)
    await saveDiscs(supabase, group, discs, result)
    result.read += 1
  }

  const { error } = await supabase.from('groups').update(checked).eq('id', group.id)
  if (error) throw error
}

async function saveDiscs(
  supabase: ServiceClient,
  group: Group,
  discs: readonly Disc[],
  result: DiscographyResult,
): Promise<void> {
  const { data, error } = await supabase.from('discs').select('mbid').eq('group_id', group.id)
  if (error) throw error
  const before = new Set(data.map((disc) => disc.mbid))

  if (discs.length > 0) {
    const { error: writeError } = await supabase.from('discs').upsert(
      discs.map((disc) => ({ ...disc, group_id: group.id })),
      { onConflict: 'group_id,mbid' },
    )
    if (writeError) throw writeError
  }
  for (const disc of discs) {
    if (!before.has(disc.mbid)) result.added.push(`${group.name} : ${disc.title}`)
  }

  // Tout disparaît d'un coup : une panne chez eux, pas une discographie effacée.
  const gone =
    discs.length > 0 ? [...before].filter((mbid) => !discs.some((disc) => disc.mbid === mbid)) : []
  if (gone.length > 0) {
    const { error: deleteError } = await supabase
      .from('discs')
      .delete()
      .eq('group_id', group.id)
      .in('mbid', gone)
    if (deleteError) throw deleteError
    result.removed += gone.length
  }
}
