// Discographies : la liste et les liens tels qu'un visiteur les voit (2026-12-27).
//
// Rudy a trouvé à la main des pages mortes et des liens vers un autre disque, sur une
// section que tous les tests disaient bonne. Ce contrôle ouvre donc de vrais liens.
import { albumTitle } from '@/lib/discs/album-title'
import { mergeDiscs, sameTitle, type ShownDisc } from '@/lib/discs/merge'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { USER_AGENT } from '@/lib/user-agent'
import { SAMPLE_MAX, type HealthCheck, type HealthContext } from './context'

const ARTISTS_SAMPLED = 25

type Line = { group_id: string }
const byGroup = <T extends Line>(rows: readonly T[]) => Map.groupBy(rows, (row) => row.group_id)

async function read(url: string): Promise<Response | null> {
  try {
    return await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    // Pas de réponse : on ne sait pas, on n'accuse personne.
    return null
  }
}

/** Ce qui cloche avec sa page Spotify, ou `null`. */
async function spotifyFault(disc: ShownDisc, others: readonly ShownDisc[]): Promise<string | null> {
  if (!disc.spotifyId) return null
  const page = encodeURIComponent(`https://open.spotify.com/album/${disc.spotifyId}`)
  const res = await read(`https://open.spotify.com/oembed?url=${page}`)
  if (res?.status === 400 || res?.status === 404) return 'page Spotify disparue'
  if (!res?.ok) return null
  const title = albumTitle(((await res.json()) as { title?: string }).title ?? '')
  // Un titre traduit est normal ; celui d'un AUTRE de ses disques, non.
  const isOther = !sameTitle({ title }, disc) && others.some((other) => sameTitle({ title }, other))
  return isOther ? `Spotify ouvre « ${title} »` : null
}

/** Ceux dont le numéro n'existe pas dans la boutique où l'on envoie le visiteur. */
async function deadAppleUrls(discs: readonly ShownDisc[]): Promise<Set<string>> {
  const dead = new Set<string>()
  const numbers = discs.flatMap(({ apple }) => {
    const [, store, id] = /music\.apple\.com\/(\w\w)\/album\/(\d+)/.exec(apple?.url ?? '') ?? []
    return apple && store ? [{ url: apple.url, store, id }] : []
  })
  for (const [store, some] of Map.groupBy(numbers, (number) => number.store)) {
    const ids = some.map(({ id }) => id).join(',')
    const res = await read(`https://itunes.apple.com/lookup?id=${ids}&country=${store}`)
    if (!res?.ok) continue
    const { results = [] } = (await res.json()) as { results?: { collectionId?: number }[] }
    const alive = new Set(results.map((found) => String(found.collectionId)))
    for (const { url, id } of some) if (!alive.has(id)) dead.add(url)
  }
  return dead
}

export async function discographies({
  supabase,
  groups,
  now,
}: HealthContext): Promise<HealthCheck[]> {
  const [albums, listed] = await Promise.all([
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
        .order('group_id')
        .order('mbid')
        .range(from, to),
    ),
  ])
  const [apple, brainz] = [byGroup(albums), byGroup(listed)]
  const today = now.toISOString().slice(0, 10)
  const shown = groups
    .filter((group) => !group.part_of && !(group.debut_date && group.debut_date > today))
    .map((group) => ({
      name: group.name,
      discs: mergeDiscs(apple.get(group.id) ?? [], brainz.get(group.id) ?? [], 'JP'),
    }))

  const silent = shown
    .map(({ name, discs }) => ({
      name,
      of: discs.length,
      missing: discs.filter((disc) => !disc.spotifyId).length,
    }))
    .filter(({ missing }) => missing > 0)
    .sort((a, b) => b.missing - a.missing)
  const empty = shown.filter(({ discs }) => discs.length === 0)
  const twice = shown.flatMap(({ name, discs }) =>
    discs
      .filter((disc, i) =>
        discs.some(
          (other, j) => j < i && other.released_on === disc.released_on && sameTitle(other, disc),
        ),
      )
      .map((disc) => `${name} : ${disc.title}`),
  )

  // Un disque au hasard chez vingt-cinq artistes, d'autres chaque jour.
  const picks = shown
    .filter(({ discs }) => discs.length > 0)
    .map((artist) => ({ artist, rank: Math.random() }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, ARTISTS_SAMPLED)
    .map(({ artist }) => ({
      ...artist,
      disc: artist.discs[Math.floor(Math.random() * artist.discs.length)],
    }))
  const dead = await deadAppleUrls(picks.map(({ disc }) => disc))
  const faults = await Promise.all(
    picks.map(async ({ name, disc, discs }) => {
      const fault = dead.has(disc.apple?.url ?? '')
        ? 'page Apple Music disparue'
        : await spotifyFault(disc, discs)
      return fault && `${name} : ${disc.title} — ${fault}`
    }),
  )
  const wrong = faults.filter((fault) => fault !== null)

  return [
    {
      id: 'wrong_disc_links',
      label: `Liens d'écoute morts ou vers un autre disque (${ARTISTS_SAMPLED} essayés par jour)`,
      severity: 'warn',
      count: wrong.length,
      sample: wrong.slice(0, SAMPLE_MAX),
    },
    {
      id: 'discs_listed_twice',
      label: 'Disques affichés deux fois',
      severity: 'warn',
      count: twice.length,
      sample: twice.slice(0, SAMPLE_MAX),
    },
    {
      id: 'discs_without_spotify',
      label: 'Disques sans page Spotify',
      severity: 'info',
      count: silent.reduce((sum, { missing }) => sum + missing, 0),
      sample: silent
        .slice(0, SAMPLE_MAX)
        .map(({ name, missing, of }) => `${name} : ${missing} sur ${of}`),
    },
    {
      id: 'artists_without_discs',
      label: 'Artistes sans aucun disque affiché',
      severity: 'info',
      count: empty.length,
      sample: empty.slice(0, SAMPLE_MAX).map(({ name }) => name),
    },
  ]
}
