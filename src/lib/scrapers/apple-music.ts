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
/** À 3 secondes l'une, le passage tient dans ses 300 secondes. */
const MAX_PER_RUN = 60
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

  const matches = albums.flatMap((candidate) => {
    const apart = Math.abs(Date.parse(candidate.releaseDate.slice(0, 10)) - day) / DAY_MS
    // « 겁쟁이 » s'appelle « Coward » chez Apple : du même artiste, le même jour.
    const isTranslated = !/[a-z]{2}/i.test(album) && apart === 0
    const title = titleScore(candidate.collectionName, album) || (isTranslated ? 1 : 0)
    if (title === 0 || apart > MAX_DAYS_APART) return []
    const by = normalize(candidate.artistName)
    // Apple écrit certains noms en coréen (« 하슬 ») : le titre exact et le jour suffisent.
    const isCredited = credited.some((name) => by.includes(name) || name.includes(by))
    if (!isCredited && (title < 2 || apart > 1)) return []
    return [{ id: candidate.collectionId, title, apart }]
  })
  return matches.sort((a, b) => b.title - a.title || a.apart - b.apart)[0]?.id ?? null
}

/** Lève si Apple refuse : le passage s'arrête au lieu d'insister. */
async function findAlbum(release: DatedRelease): Promise<number | null> {
  const { artist, album } = creditOf(release)
  const query = new URLSearchParams({
    // Un « & » dans la demande ne donne aucune réponse.
    term: `${artist} ${withoutParens(album) || album}`.replace(/\s*&\s*/g, ' '),
    entity: 'album',
    country: 'JP',
    limit: '10',
  })
  const res = await fetch(`https://itunes.apple.com/search?${query}`, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`Apple Music répond ${res.status}`)
  const { results } = (await res.json()) as { results?: StoreAlbum[] }
  return pickAlbum(release, results ?? [])
}

export interface ListenResult {
  searched: number
  found: string[]
  missing: string[]
  error: string | null
}

/** Relie à Apple Music les disques sortis depuis peu qui ne le sont pas encore. */
export async function linkNewReleases(
  supabase: ServiceClient,
  { find = findAlbum, pauseMs = PAUSE_MS, now = Date.now() } = {},
): Promise<ListenResult> {
  const { data, error } = await supabase
    .from('events')
    .select('id, title, start_at, groups!inner(name)')
    .eq('type', 'release')
    .eq('hidden', false)
    .is('apple_music_id', null)
    // « aespa debut » date un groupe, pas un disque.
    .not('title', 'ilike', '% debut')
    .gte('start_at', new Date(now - GIVE_UP_DAYS * DAY_MS).toISOString())
    .lte('start_at', new Date(now).toISOString())
    .order('start_at', { ascending: false })
    .limit(MAX_PER_RUN)
  if (error) throw error

  const result: ListenResult = { searched: 0, found: [], missing: [], error: null }
  for (const { id, title, start_at, groups } of data) {
    if (result.searched > 0) await new Promise((resolve) => setTimeout(resolve, pauseMs))
    try {
      const album = await find({ title, start_at, groupName: groups.name })
      result.searched += 1
      if (!album) {
        result.missing.push(title)
        continue
      }
      const { error: writeError } = await supabase
        .from('events')
        .update({ apple_music_id: album })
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
