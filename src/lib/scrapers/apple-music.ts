import { kstDayKey } from '@/lib/events/date'
import { creditOf, type Release } from '@/lib/events/listen'
import type { ServiceClient } from '@/lib/supabase/service'
import { USER_AGENT } from '@/lib/user-agent'
import { normalize } from './group-match'

// L'album d'une sortie chez Apple Music, reconnu par son nom ET sa date. L'API de
// recherche est ouverte, sans clé, à 20 demandes par minute.

const DAY_MS = 86_400_000
/** 20 demandes par minute, avec un peu de marge. */
const PAUSE_MS = 3_200
/** Le cron s'arrête à 300 secondes ; la suite attend demain. */
const TIME_BUDGET_MS = 240_000
/** Au-delà, un disque introuvable le restera. */
const GIVE_UP_DAYS = 45
/** Le Japon et la Corée ne datent pas toujours un disque du même jour. */
const MAX_DAYS_APART = 3

export interface StoreAlbum {
  collectionId: number
  collectionName: string
  artistName: string
  releaseDate: string
}

export type DatedRelease = Release & { start_at: string }

const withoutParens = (name: string) => name.replace(/\s*\([^)]*\)/g, '').trim()
const insideParens = (name: string) => [...name.matchAll(/\(([^)]+)\)/g)].map((m) => m[1])
const keysOf = (names: readonly string[]) => [...new Set(names.map(normalize))].filter(Boolean)

/** 2 : le nom exact. 1 : l'un contient l'autre. 0 : un autre disque. */
function titleScore(collectionName: string, album: string): 0 | 1 | 2 {
  // « Atmos - The 6th Mini Album - EP » porte trois noms possibles, et le tout.
  const parts = [collectionName, ...collectionName.split(' - ')]
  const names = keysOf([...parts, ...parts.map(withoutParens)])
  // « 二十七 (27) » : le nom d'usage est parfois celui entre parenthèses.
  const wanted = keysOf([album, withoutParens(album), ...insideParens(album)])
  if (wanted.some((key) => names.includes(key))) return 2
  const isInside = names.some((name) =>
    wanted.some(
      (key) => (key.length >= 4 && name.includes(key)) || (name.length >= 4 && key.includes(name)),
    ),
  )
  return isInside ? 1 : 0
}

/** L'album de cette sortie parmi les réponses, ou `null` : mieux vaut aucun lien qu'un faux. */
export function pickAlbum(release: DatedRelease, albums: readonly StoreAlbum[]): number | null {
  const { artist, album } = creditOf(release)
  const day = Date.parse(kstDayKey(release.start_at))
  const credited = keysOf([artist, release.groupName])

  const near = albums.flatMap((candidate) => {
    const apart = Math.abs(Date.parse(candidate.releaseDate.slice(0, 10)) - day) / DAY_MS
    if (apart > MAX_DAYS_APART) return []
    const title = titleScore(candidate.collectionName, album)
    return [{ id: candidate.collectionId, by: normalize(candidate.artistName), title, apart }]
  })
  const named = near.filter(({ by, title, apart }) => {
    // Apple écrit certains noms en coréen (« 하슬 ») : le titre exact et le jour suffisent.
    const isCredited = credited.some((name) => by.includes(name) || name.includes(by))
    return title > 0 && (isCredited || (title === 2 && apart <= 1))
  })
  if (named.length > 0) {
    return named.sort((a, b) => b.title - a.title || a.apart - b.apart)[0].id
  }
  // « Yuki no Hoshi » s'appelle « 雪の星 » chez Apple, « 겁쟁이 », « Coward » : c'est
  // son seul disque de la semaine, et il est sorti ce jour-là.
  const own = near.filter(({ by }) => by === normalize(artist))
  return own.length === 1 && own[0].apart <= 1 ? own[0].id : null
}

export type Store = 'JP' | 'US'

/** Lève si Apple refuse : le passage s'arrête au lieu d'insister. */
async function searchStore(term: string, store: Store, limit: number): Promise<StoreAlbum[]> {
  const query = new URLSearchParams({ term, entity: 'album', country: store, limit: `${limit}` })
  const res = await fetch(`https://itunes.apple.com/search?${query}`, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`Apple Music répond ${res.status}`)
  const { results } = (await res.json()) as { results?: StoreAlbum[] }
  return results ?? []
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** D'abord le disque ; à défaut, toute la discographie de l'artiste, cherchée à la date. */
export async function findAlbum(
  release: DatedRelease,
  store: Store,
  { search = searchStore, pauseMs = PAUSE_MS } = {},
): Promise<number | null> {
  const { artist, album } = creditOf(release)
  // Un « & », un « / » ou un « x » entre deux artistes, et la recherche ne rend rien.
  const plain = (text: string) =>
    text
      .replace(/\s+x\s+/gi, ' ')
      .replace(/[^\p{L}\p{N}'’.]+/gu, ' ')
      .trim()
  const terms = [
    { term: plain(`${artist} ${withoutParens(album) || album}`), limit: 10 },
    { term: plain(artist), limit: 100 },
  ]
  for (const { term, limit } of terms) {
    const found = pickAlbum(release, await search(term, store, limit))
    await wait(pauseMs)
    if (found) return found
  }
  return null
}

export interface ListenResult {
  searched: number
  found: string[]
  missing: string[]
  error: string | null
}

/** Relie à Apple Music les disques sortis depuis peu, dans les deux boutiques. */
export async function linkNewReleases(
  supabase: ServiceClient,
  { find = findAlbum, now = Date.now(), budgetMs = TIME_BUDGET_MS } = {},
): Promise<ListenResult> {
  const { data, error } = await supabase
    .from('events')
    .select('id, title, start_at, apple_music_id, apple_music_world_id, groups!inner(name)')
    .eq('type', 'release')
    .eq('hidden', false)
    // « aespa debut » date un groupe, pas un disque.
    .not('title', 'ilike', '% debut')
    .gte('start_at', new Date(now - GIVE_UP_DAYS * DAY_MS).toISOString())
    .lte('start_at', new Date(now).toISOString())
    .order('start_at', { ascending: false })
  if (error) throw error

  const result: ListenResult = { searched: 0, found: [], missing: [], error: null }
  const startedAt = Date.now()
  for (const { id, title, start_at, groups, ...known } of data) {
    if (known.apple_music_id && known.apple_music_world_id) continue
    if (Date.now() - startedAt > budgetMs) break
    const release = { title, start_at, groupName: groups.name }
    try {
      const japan = known.apple_music_id ?? (await find(release, 'JP'))
      const world = known.apple_music_world_id ?? (await find(release, 'US'))
      result.searched += 1
      if (!japan && !world) {
        result.missing.push(title)
        continue
      }
      if (japan === known.apple_music_id && world === known.apple_music_world_id) continue
      const { error: writeError } = await supabase
        .from('events')
        .update({ apple_music_id: japan, apple_music_world_id: world })
        .eq('id', id)
      if (writeError) throw writeError
      result.found.push(title)
    } catch (e) {
      result.error = e instanceof Error ? e.message : String(e)
      break
    }
  }
  return result
}
