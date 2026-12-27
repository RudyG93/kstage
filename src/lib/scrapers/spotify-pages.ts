import { albumTitle, isVariant } from '@/lib/discs/album-title'
import {
  daysApart,
  sameTitle,
  shelfOf,
  shelve,
  worldPages,
  type AppleAlbum,
  type Shelf,
} from '@/lib/discs/merge'
import { parseSpotifyArtistId } from '@/lib/spotify'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'
import { fullDate } from './discography'
import { bearsName } from './group-match'
import { byInterest } from './interest'

// La page Spotify de chaque disque, demandée à Spotify : MusicBrainz n'en connaissait que
// trois sur quatre (27/12/2026, vingt-quatre artistes). On n'en garde que le numéro, relu
// tous les trente jours : leurs conditions interdisent d'accumuler leur catalogue.

const API = 'https://api.spotify.com/v1'
const PAUSE_MS = 250
/**
 * Leur quota n'est pas publié. Le 27/12/2026, l'accès s'est coupé vingt-quatre heures après
 * 141 demandes, celles du robot Images comprises (40 par jour). On reste en dessous.
 */
const MAX_REQUESTS = 85
/** Le cron s'arrête à 300 secondes. */
const TIME_BUDGET_MS = 230_000
/** Leur maximum depuis février 2026. */
const PAGE = 10
/** Une seule adresse par disque : celle qui s'écoute au Japon. Essayé sur 39 disques, une
 * page connue ailleurs s'y écoute aussi, sauf une. */
const MARKET = 'JP'
const STALE_DAYS = 30
/** Demandes de plus par artiste, pour les disques absents de sa liste. */
const HOLES_PER_ARTIST = 4
/** Un disque tout neuf arrive parfois chez Spotify après Apple : on redemande. */
const NEW_DAYS = 14

/** Inutile de continuer : quota atteint (`retryAfter`), ou accès refusé. */
export class SpotifyStop extends Error {
  constructor(
    message: string,
    readonly retryAfter: number | null = null,
  ) {
    super(message)
  }
}

/** `null` : cette page n'existe pas. */
export type SpotifyRead = (path: string) => Promise<unknown>

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function spotifyReader(token: string): SpotifyRead {
  let lastReadAt = 0
  return async (path) => {
    for (let attempt = 0; ; attempt++) {
      const wait = lastReadAt + PAUSE_MS - Date.now()
      if (wait > 0) await sleep(wait)
      lastReadAt = Date.now()
      const res = await fetch(`${API}${path}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15_000),
      })
      if (res.status === 404) return null
      if (res.status === 429) {
        const seconds = Number(res.headers.get('retry-after')) || 0
        // Quelques secondes : trop vite. Des heures : le quota du jour.
        if (attempt === 0 && seconds > 0 && seconds <= 10) {
          await sleep(seconds * 1000)
          continue
        }
        throw new SpotifyStop('quota Spotify atteint', seconds)
      }
      if (res.status === 401 || res.status === 403) {
        throw new SpotifyStop(
          `Spotify refuse (${res.status}) : ${(await res.text()).slice(0, 150)}`,
        )
      }
      if (!res.ok) throw new Error(`Spotify répond ${res.status}`)
      return res.json()
    }
  }
}

type Fields = Record<string, unknown>
const obj = (v: unknown): Fields => (v && typeof v === 'object' ? (v as Fields) : {})
const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

interface SpotifyAlbum {
  id: string
  title: string
  kind: string
  released_on: string
  artists: { id: string; name: string }[]
}

/** Un disque chez Spotify, ou `null` si c'est une déclinaison (remix, instrumental…). */
export function parseAlbum(raw: unknown): SpotifyAlbum | null {
  const album = obj(raw)
  const [id, name] = [str(album.id), str(album.name)]
  const released_on = fullDate(str(album.release_date))
  if (!/^[A-Za-z0-9]{22}$/.test(id) || !name || !released_on || isVariant(name)) return null
  // Pour Spotify, un EP est un « single » ; Apple l'appelle EP dès quatre titres.
  const isSingle = album.album_type === 'single' && Number(album.total_tracks ?? 1) <= 3
  return {
    id,
    title: albumTitle(name),
    kind: isSingle ? 'single' : 'album',
    released_on,
    artists: list(album.artists).map((artist) => ({
      id: str(obj(artist).id),
      name: str(obj(artist).name),
    })),
  }
}

/** À chaque disque sa page : même titre d'abord, et la plus proche du jour de sortie. */
export function assignPages(
  shelves: readonly Shelf[],
  albums: readonly SpotifyAlbum[],
): Map<Shelf, string> {
  const best = new Map<Shelf, { id: string; days: number }>()
  for (const album of albums) {
    const shelf = shelfOf({ ...album, apple_music_id: null }, shelves)
    if (!shelf) continue
    const days = daysApart(shelf.released_on, album.released_on)
    if (days < (best.get(shelf)?.days ?? Infinity)) best.set(shelf, { id: album.id, days })
  }
  return new Map([...best].map(([shelf, { id }]) => [shelf, id]))
}

type Links = Record<string, string>
type Album = AppleAlbum & { group_id: string }
interface Artist {
  id: string
  name: string
  names: string[]
  links: Links
  checkedOn: string | null
  albums: Album[]
  shelves: Shelf[]
  /** Les pages que MusicBrainz connaît déjà. */
  world: ReadonlyMap<Shelf, string>
}

export interface SpotifyPagesResult {
  read: number
  requests: number
  /** Disques qui viennent de trouver leur page. */
  pages: number
  /** Artistes dont on vient de trouver la page. */
  linked: string[]
  unknown: string[]
  /** Secondes à attendre si leur quota est atteint : ce n'est pas une panne. */
  quota: number | null
  error: string | null
}

export async function refreshSpotifyPages(
  supabase: ServiceClient,
  read: SpotifyRead,
  { today = new Date().toISOString().slice(0, 10), maxRequests = MAX_REQUESTS } = {},
): Promise<SpotifyPagesResult> {
  const result: SpotifyPagesResult = {
    read: 0,
    requests: 0,
    pages: 0,
    linked: [],
    unknown: [],
    quota: null,
    error: null,
  }
  const startedAt = Date.now()
  const ask: SpotifyRead = (path) => {
    result.requests += 1
    return read(path)
  }
  try {
    for (const artist of await artistsToRead(supabase, today)) {
      if (result.requests >= maxRequests || Date.now() - startedAt > TIME_BUDGET_MS) break
      await refreshOne(supabase, artist, ask, result)
    }
  } catch (e) {
    if (e instanceof SpotifyStop && e.retryAfter !== null) result.quota = e.retryAfter
    else result.error = e instanceof Error ? e.message : String(e)
  }
  return result
}

/** Une nouveauté sans page d'abord, puis les jamais lus, les plus suivis en tête. */
async function artistsToRead(supabase: ServiceClient, today: string): Promise<Artist[]> {
  const [groups, albums, discs, interest] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('groups')
        .select('id, name, name_aliases, links, spotify_checked_at')
        .not('image_url', 'is', null)
        .is('part_of', null)
        .order('id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('apple_albums')
        .select('group_id, album_id, title, kind, released_on, stores, spotify_id')
        .order('group_id')
        .order('album_id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('discs')
        .select('group_id, mbid, title, kind, released_on, spotify_id, apple_music_id')
        .not('spotify_id', 'is', null)
        .order('group_id')
        .order('mbid')
        .range(from, to),
    ),
    byInterest(supabase),
  ])
  const albumsOf = Map.groupBy(albums, (album) => album.group_id)
  const discsOf = Map.groupBy(discs, (disc) => disc.group_id)
  const rank = ({ checkedOn, shelves, world, links }: Artist): number | null => {
    if (shelves.length === 0) return null
    const holes = shelves.filter((shelf) => !shelf.spotifyId && !world.has(shelf))
    const age = checkedOn === null ? Infinity : daysApart(checkedOn, today)
    if (age >= 1 && holes.some((shelf) => daysApart(shelf.released_on, today) <= NEW_DAYS)) return 0
    // Les demandes sont comptées : d'abord ceux à qui il manque vraiment quelque chose.
    if (checkedOn === null) return holes.length > 0 || !links.spotify ? 1 : 3
    return age >= STALE_DAYS ? 2 : null
  }
  return groups
    .toSorted(interest)
    .map((group): Artist => {
      const own = albumsOf.get(group.id) ?? []
      const shelves = shelve(own)
      return {
        id: group.id,
        name: group.name,
        names: [group.name, ...(group.name_aliases ?? [])],
        links: (group.links ?? {}) as Links,
        checkedOn: group.spotify_checked_at?.slice(0, 10) ?? null,
        albums: own,
        shelves,
        world: worldPages(shelves, discsOf.get(group.id) ?? []),
      }
    })
    .flatMap((artist) => {
      const place = rank(artist)
      return place === null ? [] : [{ artist, place }]
    })
    .sort((a, b) => a.place - b.place)
    .map(({ artist }) => artist)
}

const SEARCHES = 2
const searchable = (text: string) => text.replace(/["“”]/g, ' ').trim()

/**
 * Sa page, par l'un de ses disques : même titre, même semaine, et un artiste de ce nom.
 * Le nom seul donnait « Weird Al » Yankovic à WEi.
 */
async function findArtist(artist: Artist, ask: SpotifyRead): Promise<string | null> {
  // Un titre long a moins d'homonymes ; trop long, leur recherche s'y perd.
  const tries = artist.shelves
    .filter(({ title }) => title.length <= 40)
    .toSorted((a, b) => b.title.length - a.title.length)
    .slice(0, SEARCHES)
  for (const shelf of tries) {
    const q = `album:"${searchable(shelf.title)}" artist:"${searchable(artist.name)}"`
    const query = new URLSearchParams({ q, type: 'album', market: MARKET, limit: String(PAGE) })
    const found = obj(obj(await ask(`/search?${query}`)).albums)
    for (const raw of list(found.items)) {
      const album = parseAlbum(raw)
      if (!album || !sameTitle(album, shelf)) continue
      if (daysApart(album.released_on, shelf.released_on) > 7) continue
      const page = album.artists.find(({ name }) => bearsName(artist.names, name))
      if (page) return page.id
    }
  }
  return null
}

async function readAlbums(artistId: string, ask: SpotifyRead): Promise<SpotifyAlbum[] | null> {
  const albums: SpotifyAlbum[] = []
  for (let offset = 0; ; offset += PAGE) {
    const query = `include_groups=album,single,compilation&market=${MARKET}&limit=${PAGE}&offset=${offset}`
    const answer = await ask(`/artists/${artistId}/albums?${query}`)
    if (answer === null) return null
    const page = obj(answer)
    const items = list(page.items)
    albums.push(...items.flatMap((item) => parseAlbum(item) ?? []))
    if (!page.next || items.length === 0) return albums
  }
}

/**
 * Un disque absent de sa liste, retrouvé par ses titres. « K-POP ScreaM 1 », d'aespa, est
 * rangé chez son label ; « Better Things » n'existe que dans « Better Things (Sped Up +
 * Slowed Down) », avec l'original. La preuve : un titre chanté par lui.
 */
async function findDisc(artist: Artist, shelf: Shelf, ask: SpotifyRead): Promise<string | null> {
  const title = searchable(shelf.title)
  const field = shelf.kind === 'single' ? 'track' : 'album'
  const query = new URLSearchParams({
    q: `${field}:"${title}" artist:"${searchable(artist.name)}"`,
    type: 'track',
    market: MARKET,
    limit: String(PAGE),
  })
  const tracks = list(obj(obj(await ask(`/search?${query}`)).tracks).items).map(obj)
  const discs = tracks.flatMap((track) => {
    const isHis = list(track.artists).some((one) => bearsName(artist.names, str(obj(one).name)))
    const album = obj(track.album)
    const [id, name] = [str(album.id), str(album.name)]
    const day = fullDate(str(album.release_date))
    if (!isHis || !day || !/^[A-Za-z0-9]{22}$/.test(id)) return []
    const days = daysApart(day, shelf.released_on)
    if (days <= 7 && sameTitle({ title: albumTitle(name) }, shelf)) return [{ id, days }]
    // Le même nom en plus long, avec l'original dedans.
    const holdsIt =
      shelf.kind === 'single' &&
      days <= 60 &&
      sameTitle({ title: str(track.name) }, shelf) &&
      name.toLowerCase().startsWith(shelf.title.toLowerCase())
    return holdsIt ? [{ id, days: days + 100 }] : []
  })
  return discs.toSorted((a, b) => a.days - b.days)[0]?.id ?? null
}

async function refreshOne(
  supabase: ServiceClient,
  artist: Artist,
  ask: SpotifyRead,
  result: SpotifyPagesResult,
): Promise<void> {
  const known = parseSpotifyArtistId(artist.links.spotify)
  const spotifyId = known ?? (await findArtist(artist, ask))
  const albums = spotifyId ? await readAlbums(spotifyId, ask) : null
  const checked: { spotify_checked_at: string; links?: Links } = {
    spotify_checked_at: new Date().toISOString(),
  }

  if (!spotifyId || !albums) result.unknown.push(artist.name)
  else {
    if (!known) {
      checked.links = {
        ...artist.links,
        spotify: `https://open.spotify.com/artist/${spotifyId}`,
      }
      result.linked.push(artist.name)
    }
    const pages: Map<Shelf, string | null> = assignPages(artist.shelves, albums)
    // Les plus récents d'abord ; ceux qu'on n'a pas pu chercher gardent leur page.
    const absent = artist.shelves.filter((shelf) => !pages.has(shelf) && !artist.world.has(shelf))
    for (const shelf of absent.toReversed().slice(0, HOLES_PER_ARTIST)) {
      pages.set(shelf, await findDisc(artist, shelf, ask))
    }
    const changed = artist.shelves.flatMap((shelf) => {
      const spotify_id = pages.get(shelf)
      if (spotify_id === undefined) return []
      if (spotify_id && !shelf.spotifyId) result.pages += 1
      return artist.albums
        .filter(({ album_id }) => shelf.albumIds.includes(album_id))
        .filter((album) => (album.spotify_id ?? null) !== spotify_id)
        .map((album) => ({ ...album, spotify_id }))
    })
    // Rien du tout chez eux : une réponse vide n'efface pas des pages connues.
    if (changed.length > 0 && albums.length > 0) {
      const { error } = await supabase
        .from('apple_albums')
        .upsert(changed, { onConflict: 'group_id,album_id' })
      if (error) throw error
    }
    result.read += 1
  }

  const { error } = await supabase.from('groups').update(checked).eq('id', artist.id)
  if (error) throw error
}
