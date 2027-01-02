import { albumKind, albumTitle, isVariant, originalOf } from '@/lib/discs/album-title'
import { daysApart, sameTitle, type AppleAlbum } from '@/lib/discs/merge'
import { STORES, type Store } from '@/lib/discs/stores'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'
import { isSameArtist, knownSongs } from './discography'
import { bearsName, isSameArtistName, normalize } from './group-match'
import { patientFetch } from './patient-fetch'
import { loadSubUnits } from './sub-units'

// Tous les disques de tous les artistes chez Apple Music, pays par pays. L'API est
// ouverte, sans clé, à 20 demandes par minute, et répond pour cent artistes à la fois.

const PAUSE_MS = 3_200
/** Mesuré le 2027-01-02 : rien ne manque, et les cent plus gros (4 800 disques) prennent 18 s. */
const ARTISTS_PER_READ = 100
const ALBUMS_PER_READ = 150
/** Le cron s'arrête à 300 secondes, et un lot commencé va au bout. */
const TIME_BUDGET_MS = 220_000
/** Si tout ne tient pas dans un passage, le lendemain commence plus loin. */
const KNOWN_PER_DAY = 200
const LOST_PER_DAY = 20
const ROWS_PER_WRITE = 500

interface Result {
  wrapperType?: string
  artistId?: number
  artistName?: string
  collectionId?: number
  collectionName?: string
  releaseDate?: string
}
export type Lookup = (ids: readonly number[], store: Store, albums: boolean) => Promise<Result[]>
export type Search = (name: string) => Promise<Result[]>

/** Les quatre boutiques se lisent ensemble : c'est le départ de chaque demande qu'on espace. */
let nextReadAt = 0
async function ask(path: string): Promise<Result[]> {
  const startAt = Math.max(Date.now(), nextReadAt)
  nextReadAt = startAt + PAUSE_MS
  await new Promise((resolve) => setTimeout(resolve, startAt - Date.now()))
  const res = await patientFetch(`https://itunes.apple.com/${path}`, { timeoutMs: 45_000 })
  if (!res.ok) throw new Error(`Apple Music répond ${res.status}`)
  return ((await res.json()) as { results?: Result[] }).results ?? []
}
const lookup: Lookup = (ids, store, albums) => {
  const query = new URLSearchParams({
    id: ids.join(','),
    country: store,
    ...(albums ? { entity: 'album', limit: '200' } : {}),
  })
  return ask(`lookup?${query}`)
}
const searchArtist: Search = (name) =>
  ask(
    `search?${new URLSearchParams({ term: name, entity: 'musicArtist', country: 'us', limit: '25' })}`,
  )

type Links = Record<string, string>
interface Artist {
  id: string
  name: string
  aliases: string[]
  links: Links
  debut: string | null
  appleId: number | null
  /** Le groupe chez qui sont rangés les clips de cette sous-unité. */
  main?: Artist
}

const appleArtistId = (links: Links) => {
  const id = /music\.apple\.com\/(?:[a-z]{2}\/)?artist\/(?:[^/]+\/)?(\d+)/.exec(
    links.apple_music ?? '',
  )?.[1]
  return id ? Number(id) : null
}

/** `original` : le titre du vrai disque, si celui-ci n'en est qu'une édition. */
type FoundAlbum = Omit<AppleAlbum, 'stores' | 'spotify_id'> & { original: string | null }

/** La même liste, commencée chaque jour `step` artistes plus loin. */
function inTurn<T>(items: readonly T[], step: number, today: string): T[] {
  const start = (Math.floor(Date.parse(today) / 86_400_000) * step) % Math.max(items.length, 1)
  return [...items.slice(start), ...items.slice(0, start)]
}

function* chunks<T>(items: readonly T[], size: number) {
  for (let i = 0; i < items.length; i += size) yield items.slice(i, i + size)
}

/**
 * Les albums d'une réponse, rangés par artiste. Apple donne l'artiste, puis ses disques ;
 * un duo porte le numéro de quelqu'un d'autre, c'est donc l'ordre qui dit à qui il est.
 */
export function albumsByArtist(results: readonly Result[]): Map<number, FoundAlbum[]> {
  const byArtist = new Map<number, FoundAlbum[]>()
  let current: { name: string; albums: FoundAlbum[] } | null = null
  for (const item of results) {
    if (item.wrapperType === 'artist' && item.artistId) {
      current = { name: normalize(item.artistName ?? ''), albums: [] }
      byArtist.set(item.artistId, current.albums)
      continue
    }
    const { collectionId, collectionName, artistName, releaseDate } = item
    if (!current || !collectionId || !collectionName || !releaseDate) continue
    // Son disque à lui : ni invité (« SoulMate (feat. IU) »), ni un parmi d'autres. Les
    // duos ajoutaient 433 lignes, presque toutes des émissions et des séries.
    if (!normalize(artistName ?? '').startsWith(current.name)) continue
    const original = originalOf(collectionName)
    if (original === null && isVariant(collectionName)) continue
    current.albums.push({
      album_id: collectionId,
      title: albumTitle(collectionName),
      kind: albumKind(collectionName),
      released_on: releaseDate.slice(0, 10),
      original,
    })
  }
  return byArtist
}

/** Une édition spéciale ne compte que si l'original n'est nulle part, dans aucune boutique. */
const isSpare = (album: FoundAlbum, all: readonly FoundAlbum[]) =>
  album.original !== null &&
  all.some((other) => other.original === null && sameTitle(other, { title: album.original! }))

/** Un disque d'avant ses débuts : émission de sélection, ou homonyme. */
const EARLY_DAYS = 200
/** Deux ans avant ses débuts, ce n'est plus lui : « Pentagon », 2002. */
const TOO_EARLY_DAYS = 730
const daysBeforeDebut = (album: { released_on: string }, debut: string | null) =>
  debut && album.released_on < debut ? daysApart(album.released_on, debut) : 0

/** A.C.E, débuts en 2017, avait pour toute discographie un disque de 2011. */
const isNamesake = (albums: readonly { released_on: string }[], debut: string | null) =>
  albums.filter((album) => daysBeforeDebut(album, debut) > EARLY_DAYS).length > albums.length / 2

export interface AppleAlbumsResult {
  /** Artistes lus dans toutes les boutiques. */
  read: number
  albums: number
  added: number
  removed: number
  /** Artistes dont on vient de trouver la page. */
  linked: string[]
  /** La page Apple est celle d'un autre : rien n'est écrit. */
  mismatched: string[]
  error: string | null
}

export async function refreshAppleAlbums(
  supabase: ServiceClient,
  {
    find = lookup,
    search = searchArtist,
    budgetMs = TIME_BUDGET_MS,
    today = new Date().toISOString().slice(0, 10),
  } = {},
): Promise<AppleAlbumsResult> {
  const result: AppleAlbumsResult = {
    read: 0,
    albums: 0,
    added: 0,
    removed: 0,
    linked: [],
    mismatched: [],
    error: null,
  }
  const startedAt = Date.now()
  const rows = await fetchAllRows((from, to) =>
    supabase
      .from('groups')
      .select('id, name, name_aliases, links, debut_date')
      .not('image_url', 'is', null)
      // Une sous-unité de tripleS sort tout sous le nom de son groupe.
      .is('part_of', null)
      .order('id')
      .range(from, to),
  )
  const groups: Artist[] = rows.map(({ id, name, name_aliases, links, debut_date }) => ({
    id,
    name,
    aliases: name_aliases ?? [],
    links: (links ?? {}) as Links,
    debut: debut_date,
    appleId: appleArtistId((links ?? {}) as Links),
  }))
  // « Hey Mama! » est sur la page d'EXO-CBX, pas sur celle d'EXO.
  const units = (await loadSubUnits(supabase)).map(
    ({ id, name, name_aliases, links, debut_date, main }): Artist => ({
      id,
      name,
      aliases: name_aliases,
      links,
      debut: debut_date,
      appleId: appleArtistId(links),
      main: groups.find((group) => group.id === main),
    }),
  )
  const artists = [...groups, ...units]

  try {
    await findPages(supabase, artists, find, result)
    const known = inTurn(
      artists.filter((artist) => artist.appleId !== null),
      KNOWN_PER_DAY,
      today,
    )
    for (const batch of chunks(known, ARTISTS_PER_READ)) {
      if (Date.now() - startedAt > budgetMs) {
        throw new Error(`Temps écoulé : ${result.read} artistes lus sur ${known.length}`)
      }
      await readBatch(supabase, batch, find, today, result)
    }
    // Le temps qui reste.
    const lost = artists.filter((artist) => artist.appleId === null)
    const found: Artist[] = []
    for (const artist of inTurn(lost, LOST_PER_DAY, today)) {
      if (Date.now() - startedAt > budgetMs) break
      if (await searchPage(supabase, artist, { find, search }, result)) found.push(artist)
    }
    for (const batch of chunks(found, ARTISTS_PER_READ)) {
      await readBatch(supabase, batch, find, today, result)
    }
  } catch (e) {
    result.error = e instanceof Error ? e.message : String(e)
  }
  return result
}

/** Sans lien vers Apple Music : la page de celui qui a sorti ses disques déjà reconnus. */
async function findPages(
  supabase: ServiceClient,
  artists: readonly Artist[],
  find: Lookup,
  result: AppleAlbumsResult,
): Promise<void> {
  const lost = new Map(artists.filter((a) => a.appleId === null).map((a) => [a.id, a]))
  if (lost.size === 0) return
  const releases = await fetchAllRows((from, to) =>
    supabase
      .from('events')
      .select('group_id, apple_music_id, apple_music_world_id')
      .eq('type', 'release')
      .eq('hidden', false)
      .order('id')
      .range(from, to),
  )
  for (const [store, column] of [
    ['us', 'apple_music_world_id'],
    ['jp', 'apple_music_id'],
  ] as const) {
    const ownerOf = new Map(
      releases.flatMap((release) => {
        const owner = lost.get(release.group_id ?? '')
        const album = release[column]
        return owner?.appleId === null && album ? [[album, owner] as const] : []
      }),
    )
    for (const ids of chunks([...ownerOf.keys()], ALBUMS_PER_READ)) {
      for (const { collectionId, artistId, artistName } of await find(ids, store, false)) {
        const owner = ownerOf.get(collectionId ?? 0)
        if (!owner || owner.appleId !== null || !artistId) continue
        // Un duo a sa propre page : seul son nom exact compte.
        if (!hasHisName(owner, artistName)) continue
        await savePage(supabase, owner, artistId, result)
      }
    }
  }
}

const hasHisName = (artist: Artist, name = '') => bearsName([artist.name, ...artist.aliases], name)

async function savePage(
  supabase: ServiceClient,
  artist: Artist,
  appleId: number,
  result: AppleAlbumsResult,
): Promise<void> {
  artist.appleId = appleId
  const apple_music = `https://music.apple.com/us/artist/${appleId}`
  const { error } = await supabase
    .from('groups')
    .update({ links: { ...artist.links, apple_music } })
    .eq('id', artist.id)
  if (error) throw error
  result.linked.push(artist.name)
}

/** Par son nom, avec pour preuve un disque du même jour qu'un clip ou une sortie déjà connus. */
async function searchPage(
  supabase: ServiceClient,
  artist: Artist,
  { find, search }: { find: Lookup; search: Search },
  result: AppleAlbumsResult,
): Promise<boolean> {
  const songs = await knownSongs(supabase, artist.main ?? artist)
  if (songs.length === 0) return false
  const namesakes = (await search(artist.name))
    .filter((page) => page.artistId && hasHisName(artist, page.artistName))
    .map((page) => page.artistId!)
    // « MAMAMOO+ » et MAMAMOO ont le même nom, à un signe près.
    .filter((id) => id !== artist.main?.appleId)
  if (namesakes.length === 0) return false
  const pages = albumsByArtist(await find(namesakes.slice(0, 10), 'us', true))
  for (const [appleId, albums] of pages) {
    const discs = albums.map(({ title, released_on }) => ({ title, date: released_on }))
    // Apple mêle parfois deux artistes sur une page (AVION, 2004 et 2024) : mieux vaut rien.
    if (!isSameArtist(songs, discs) || isNamesake(albums, artist.debut)) continue
    await savePage(supabase, artist, appleId, result)
    return true
  }
  return false
}

async function readBatch(
  supabase: ServiceClient,
  batch: readonly Artist[],
  find: Lookup,
  today: string,
  result: AppleAlbumsResult,
): Promise<void> {
  const ids = [...new Set(batch.map((artist) => artist.appleId!))]
  const seen = new Map<Store, Map<number, FoundAlbum[]>>()
  const names = new Map<number, string>()
  const answers = await Promise.all(STORES.map((store) => find(ids, store, true)))
  for (const [i, store] of STORES.entries()) {
    const results = answers[i]
    // Une réponse vide est une panne : elle effacerait les numéros de cette boutique.
    if (results.length === 0) throw new Error(`Apple Music ne répond rien pour « ${store} »`)
    seen.set(store, albumsByArtist(results))
    // Le nom de la boutique américaine : la coréenne écrit « 아이유 » pour IU.
    if (store !== 'us') continue
    for (const item of results) {
      if (item.wrapperType === 'artist') names.set(item.artistId ?? 0, item.artistName ?? '')
    }
  }

  const fresh = new Map<string, Map<number, AppleAlbum>>()
  for (const artist of batch) {
    const name = names.get(artist.appleId!)
    if (name === undefined) continue
    if (!isSameArtistName(artist.name, name, artist.aliases)) {
      result.mismatched.push(`${artist.name} ≠ ${name}`)
      continue
    }
    if (isNamesake(seen.get('us')!.get(artist.appleId!) ?? [], artist.debut)) {
      result.mismatched.push(`${artist.name} : page d’un homonyme`)
      continue
    }
    const albums = new Map<number, AppleAlbum>()
    const all = STORES.flatMap((store) => seen.get(store)!.get(artist.appleId!) ?? [])
    for (const store of STORES) {
      for (const found of seen.get(store)!.get(artist.appleId!) ?? []) {
        if (isSpare(found, all)) continue
        const { album_id, title, kind, released_on } = found
        const album = { album_id, title, kind, released_on }
        // En précommande : pas encore un disque.
        if (album.released_on > today) continue
        if (daysBeforeDebut(album, artist.debut) > TOO_EARLY_DAYS) continue
        const known = albums.get(album.album_id)
        if (known) known.stores.push(store)
        else albums.set(album.album_id, { ...album, stores: [store] })
      }
    }
    fresh.set(artist.id, albums)
    result.read += 1
    result.albums += albums.size
  }
  await save(supabase, fresh, result)
}

async function save(
  supabase: ServiceClient,
  fresh: ReadonlyMap<string, ReadonlyMap<number, AppleAlbum>>,
  result: AppleAlbumsResult,
): Promise<void> {
  const stored = await fetchAllRows((from, to) =>
    supabase
      .from('apple_albums')
      .select('group_id, album_id')
      .in('group_id', [...fresh.keys()])
      .order('group_id')
      .order('album_id')
      .range(from, to),
  )
  const before = new Set(stored.map((row) => `${row.group_id}:${row.album_id}`))

  const rows = [...fresh].flatMap(([group_id, albums]) =>
    [...albums.values()].map((album) => ({ ...album, group_id })),
  )
  for (const some of chunks(rows, ROWS_PER_WRITE)) {
    const { error } = await supabase
      .from('apple_albums')
      .upsert(some, { onConflict: 'group_id,album_id' })
    if (error) throw error
  }
  result.added += rows.filter((row) => !before.has(`${row.group_id}:${row.album_id}`)).length

  for (const [group_id, albums] of fresh) {
    // Plus un seul disque d'un coup : une panne chez Apple, pas une discographie effacée.
    if (albums.size === 0) continue
    const gone = stored
      .filter((row) => row.group_id === group_id && !albums.has(row.album_id))
      .map((row) => row.album_id)
    if (gone.length === 0) continue
    const { error } = await supabase
      .from('apple_albums')
      .delete()
      .eq('group_id', group_id)
      .in('album_id', gone)
    if (error) throw error
    result.removed += gone.length
  }
}
