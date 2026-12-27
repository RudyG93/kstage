import { albumKind, albumTitle, isVariant } from '@/lib/discs/album-title'
import type { AppleAlbum } from '@/lib/discs/merge'
import { STORES, type Store } from '@/lib/discs/stores'
import { spotifyNameMatches } from '@/lib/spotify'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'
import { USER_AGENT } from '@/lib/user-agent'
import { normalize } from './group-match'

// Tous les disques de tous les artistes chez Apple Music, pays par pays. L'API est
// ouverte, sans clé, à 20 demandes par minute, et répond pour 25 artistes à la fois :
// tout tient en un passage (mesuré : 167 artistes, 25 secondes par boutique).

const PAUSE_MS = 3_200
const ARTISTS_PER_READ = 25
const ALBUMS_PER_READ = 150
/** Le cron s'arrête à 300 secondes. */
const TIME_BUDGET_MS = 240_000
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

let lastReadAt = 0
const lookup: Lookup = async (ids, store, albums) => {
  const wait = lastReadAt + PAUSE_MS - Date.now()
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
  lastReadAt = Date.now()
  const query = new URLSearchParams({
    id: ids.join(','),
    country: store,
    ...(albums ? { entity: 'album', limit: '200' } : {}),
  })
  const res = await fetch(`https://itunes.apple.com/lookup?${query}`, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) throw new Error(`Apple Music répond ${res.status}`)
  return ((await res.json()) as { results?: Result[] }).results ?? []
}

type Links = Record<string, string>
interface Artist {
  id: string
  name: string
  aliases: string[]
  links: Links
  appleId: number | null
}

const appleArtistId = (links: Links) => {
  const id = /music\.apple\.com\/(?:[a-z]{2}\/)?artist\/(?:[^/]+\/)?(\d+)/.exec(
    links.apple_music ?? '',
  )?.[1]
  return id ? Number(id) : null
}

function* chunks<T>(items: readonly T[], size: number) {
  for (let i = 0; i < items.length; i += size) yield items.slice(i, i + size)
}

/**
 * Les albums d'une réponse, rangés par artiste. Apple donne l'artiste, puis ses disques ;
 * un duo porte le numéro de quelqu'un d'autre, c'est donc l'ordre qui dit à qui il est.
 */
export function albumsByArtist(
  results: readonly Result[],
): Map<number, Omit<AppleAlbum, 'stores'>[]> {
  const byArtist = new Map<number, Omit<AppleAlbum, 'stores'>[]>()
  let current: { name: string; albums: Omit<AppleAlbum, 'stores'>[] } | null = null
  for (const item of results) {
    if (item.wrapperType === 'artist' && item.artistId) {
      current = { name: normalize(item.artistName ?? ''), albums: [] }
      byArtist.set(item.artistId, current.albums)
      continue
    }
    const { collectionId, collectionName, artistName, releaseDate } = item
    if (!current || !collectionId || !collectionName || !releaseDate) continue
    // Son disque à lui : pas un invité (« SoulMate (feat. IU) »), pas une déclinaison.
    if (!normalize(artistName ?? '').startsWith(current.name) || isVariant(collectionName)) continue
    current.albums.push({
      album_id: collectionId,
      title: albumTitle(collectionName),
      kind: albumKind(collectionName),
      released_on: releaseDate.slice(0, 10),
    })
  }
  return byArtist
}

export interface AppleAlbumsResult {
  /** Artistes lus dans toutes les boutiques. */
  read: number
  albums: number
  added: number
  removed: number
  /** Artistes dont on vient de trouver la page. */
  linked: string[]
  /** La page Apple ne porte pas le nom de l'artiste : rien n'est écrit. */
  mismatched: string[]
  error: string | null
}

export async function refreshAppleAlbums(
  supabase: ServiceClient,
  { find = lookup, budgetMs = TIME_BUDGET_MS, today = new Date().toISOString().slice(0, 10) } = {},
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
      .select('id, name, name_aliases, links')
      .not('image_url', 'is', null)
      // Une sous-unité de tripleS sort tout sous le nom de son groupe.
      .is('part_of', null)
      .order('id')
      .range(from, to),
  )
  const artists: Artist[] = rows.map(({ id, name, name_aliases, links }) => ({
    id,
    name,
    aliases: name_aliases ?? [],
    links: (links ?? {}) as Links,
    appleId: appleArtistId((links ?? {}) as Links),
  }))

  try {
    await findPages(supabase, artists, find, result)
    const known = artists.filter((artist) => artist.appleId !== null)
    for (const batch of chunks(known, ARTISTS_PER_READ)) {
      if (Date.now() - startedAt > budgetMs) {
        throw new Error(`Temps écoulé : ${result.read} artistes lus sur ${known.length}`)
      }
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
        const isHim = [owner.name, ...owner.aliases].some(
          (name) => normalize(name) === normalize(artistName ?? ''),
        )
        if (!isHim) continue
        owner.appleId = artistId
        const { error } = await supabase
          .from('groups')
          .update({
            links: { ...owner.links, apple_music: `https://music.apple.com/us/artist/${artistId}` },
          })
          .eq('id', owner.id)
        if (error) throw error
        result.linked.push(owner.name)
      }
    }
  }
}

async function readBatch(
  supabase: ServiceClient,
  batch: readonly Artist[],
  find: Lookup,
  today: string,
  result: AppleAlbumsResult,
): Promise<void> {
  const ids = [...new Set(batch.map((artist) => artist.appleId!))]
  const seen = new Map<Store, Map<number, Omit<AppleAlbum, 'stores'>[]>>()
  const names = new Map<number, string>()
  for (const store of STORES) {
    const results = await find(ids, store, true)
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
    if (!spotifyNameMatches(artist.name, name, artist.aliases)) {
      result.mismatched.push(`${artist.name} ≠ ${name}`)
      continue
    }
    const albums = new Map<number, AppleAlbum>()
    for (const store of STORES) {
      for (const album of seen.get(store)!.get(artist.appleId!) ?? []) {
        // En précommande : pas encore un disque.
        if (album.released_on > today) continue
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
