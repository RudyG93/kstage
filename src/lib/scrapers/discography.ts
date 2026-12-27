import { creditOf } from '@/lib/events/listen'
import { displaySongTitle } from '@/lib/events/title'
import { parseSpotifyArtistId } from '@/lib/spotify'
import type { ServiceClient } from '@/lib/supabase/service'
import type { Json } from '@/types/database'
import { normalize } from './group-match'
import { artistsNamed, extractLinks, mbFetch } from './musicbrainz'

// Les disques d'un artiste chez MusicBrainz, une base libre tenue par ses lecteurs :
// titre, date, et l'adresse exacte de chacun chez Spotify et Apple Music.

const DAY_MS = 86_400_000
/** Le cron s'arrête à 300 secondes ; la suite attend le passage suivant. */
const TIME_BUDGET_MS = 230_000
const PAGE = 100
/** Trois artistes de suite sans réponse : leur serveur est débordé, on n'insiste pas. */
const MAX_FAILURES = 3

export const DISC_KINDS = ['album', 'ep', 'single'] as const
export type DiscKind = (typeof DISC_KINDS)[number]

export interface Disc {
  mbid: string
  title: string
  kind: DiscKind
  released_on: string
  spotify_id: string | null
  apple_music_id: number | null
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
function fullDate(date: string): string | null {
  const [, year, month = '01', day = '01'] = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(date) ?? []
  return year ? `${year}-${month}-${day}` : null
}

/** Remix, live, bande originale : pas un disque de l'artiste. Une compilation, si. */
const isOwnWork = (types: unknown[]) => types.every((type) => type === 'Compilation')

/** Une ligne par disque : MusicBrainz en a une par édition, et par pays. */
export function parseDiscs(releases: readonly unknown[]): Disc[] {
  const discs = new Map<string, Disc>()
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
    // La première date connue est parfois inventée (« 2023-01-01 ») : celle de l'édition
    // en ligne est la bonne.
    if (!isLinked && onlineOn && (disc.spotify_id || disc.apple_music_id)) {
      disc.released_on = onlineOn
    }
    discs.set(mbid, disc)
  }
  const reachable = [...discs.values()].filter((d) => d.spotify_id || d.apple_music_id)
  return withoutPromoSingles(reachable).sort((a, b) => b.released_on.localeCompare(a.released_on))
}

/** « LEMONADE », le titre sorti seul pour annoncer « LEMONADE », l'album : un seul disque. */
function withoutPromoSingles(discs: readonly Disc[]): Disc[] {
  return discs.filter(
    (single) =>
      single.kind !== 'single' ||
      !discs.some(
        (disc) =>
          disc.kind !== 'single' &&
          normalize(disc.title) === normalize(single.title) &&
          daysApart(disc.released_on, single.released_on) <= 60,
      ),
  )
}

const daysApart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY_MS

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
    const key = normalize(str(title))
    if (key.length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
    return songs.some((song) => normalize(song.title) === key && daysApart(song.day, day) <= 14)
  })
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

/** Par son lien Spotify : aucun homonyme possible. */
async function artistBySpotify(links: Links, read: Read): Promise<string | null> {
  const id = parseSpotifyArtistId(links.spotify)
  if (!id) return null
  const url = encodeURIComponent(`https://open.spotify.com/artist/${id}`)
  const page = obj(await read(`/url?resource=${url}&inc=artist-rels&fmt=json`))
  const [relation] = list(page.relations).map(obj)
  return str(obj(relation?.artist).id) || null
}

interface Group {
  id: string
  name: string
  links: Links
  mbid: string | null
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
    const page = obj(await read(`/release?artist=${id}&status=official&limit=${PAGE}&fmt=json`))
    if (isSameArtist(songs, list(page.releases))) return id
  }
  return null
}

async function knownSongs(supabase: ServiceClient, group: Group): Promise<KnownSong[]> {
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
  error: string | null
}

/** Relit les disques des artistes qui attendent depuis le plus longtemps. */
export async function refreshDiscographies(
  supabase: ServiceClient,
  { read = mbFetch, budgetMs = TIME_BUDGET_MS }: { read?: Read; budgetMs?: number } = {},
): Promise<DiscographyResult> {
  const { data, error } = await supabase
    .from('groups')
    .select('id, name, links, mbid')
    .not('image_url', 'is', null)
    // Une sous-unité de tripleS sort tout sous le nom de son groupe.
    .is('part_of', null)
    .order('discs_checked_at', { ascending: true, nullsFirst: true })
    .order('discreet', { ascending: true })
    .limit(200)
  if (error) throw error

  const result: DiscographyResult = {
    read: 0,
    added: [],
    removed: 0,
    linked: [],
    unknown: [],
    error: null,
  }
  const startedAt = Date.now()
  let failures = 0
  for (const row of data) {
    if (Date.now() - startedAt > budgetMs) break
    const group: Group = { ...row, links: (row.links ?? {}) as Links }
    try {
      await refreshOne(supabase, group, read, result)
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
  read: Read,
  result: DiscographyResult,
): Promise<void> {
  const mbid =
    group.mbid ??
    (await artistBySpotify(group.links, read)) ??
    (await artistByName(group, await knownSongs(supabase, group), read))
  const checked: { discs_checked_at: string; mbid?: string; links?: Json } = {
    discs_checked_at: new Date().toISOString(),
  }

  if (!mbid) result.unknown.push(group.name)
  else {
    if (!group.mbid) {
      checked.mbid = mbid
      const known = extractLinks(await read(`/artist/${mbid}?inc=url-rels&fmt=json`))
      const missing = Object.keys(known).filter((key) => !group.links[key])
      if (missing.length > 0) {
        // Un lien déjà choisi n'est jamais remplacé.
        checked.links = { ...known, ...group.links }
        result.linked.push(`${group.name} : ${missing.join(', ')}`)
      }
    }
    await saveDiscs(supabase, group, parseDiscs(await readReleases(mbid, read)), result)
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
