import { buildEventSlug, generateUniqueSlug, slugify } from '@/lib/events/slug'
import { displayEventTitle } from '@/lib/events/title'
import { extractYouTubeId } from '@/lib/events/youtube-id'
import { MUSIC_VIDEO } from '@/lib/comebacks/story'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'
import type { Json } from '@/types/database'
import { shouldUpgradeTitle } from './comeback-ingest'
import { fetchCategoryPages, type WikiPage } from './kpop-wiki/client'
import { ourArtists } from './kpop-wiki/disc-pages'
import { pageOf } from './kpop-wiki/release-match'
import { parseReleasePage } from './kpop-wiki/release-page'
import { fetchSnippets, fetchVideosAsUploads, scrapeGroup } from './youtube'

/** Les pages /comeback commencent là où nos sources de sorties sont sérieuses. */
const FIRST_DAY = '2025-12-31T15:00:00Z' // 1er janvier 2026, à Séoul
/** Une vidéo sort encore des semaines après le disque. */
const STILL_FRESH_DAYS = 60
/** Le wiki en avait 1 823 pour 2026. */
const MAX_PAGES = 4_000

export interface ReleasePagesResult {
  pages: number
  releases: number
  /** Celles qui viennent d'avoir leur page. */
  added: string[]
  renamed: string[]
  videos: number
  units: number
  slugs: number
  /** Les clips que nos chaînes n'avaient pas donnés. */
  clips: number
  /** Les passages dont on connaît maintenant la chanson. */
  stages: number
  error: string | null
}

/** Les années où une sortie bouge encore : celle d'il y a deux mois, celle-ci, et la suivante. */
function yearsToRead(now: Date): number[] {
  const recent = new Date(now.getTime() - STILL_FRESH_DAYS * 86_400_000).getUTCFullYear()
  const next = now.getUTCMonth() >= 8 ? now.getUTCFullYear() + 1 : now.getUTCFullYear()
  return Array.from({ length: next - recent + 1 }, (_, i) => recent + i)
}

async function readWiki(now: Date): Promise<{ pages: WikiPage[]; error: string | null }> {
  const read: WikiPage[] = []
  for (const year of yearsToRead(now)) {
    const { pages, error } = await fetchCategoryPages(`${year} releases`, MAX_PAGES)
    read.push(...pages)
    if (error) return { pages: read, error }
  }
  return { pages: read, error: null }
}

/**
 * Relit les sorties de Kpop Wiki, et complète les nôtres : titres, morceau principal, vidéos
 * avec leur jour. Une sortie sans nom (« BEGRITZ debut ») prend le sien.
 */
export async function refreshReleasePages(
  supabase: ServiceClient,
  apiKey: string,
  now: Date = new Date(),
  { read = readWiki, ask = fetchSnippets, addClips = addMissingClips } = {},
): Promise<ReleasePagesResult> {
  const [artists, releases, known, wiki] = await Promise.all([
    ourArtists(supabase),
    ourReleases(supabase),
    fetchAllRows((from, to) =>
      supabase.from('release_pages').select('event_id').order('event_id').range(from, to),
    ),
    read(now),
  ])
  const pages = wiki.pages.flatMap((page) => parseReleasePage(page) ?? [])
  const artistOf = new Map(artists.map((artist) => [artist.id, artist]))
  const found = releases.flatMap((release) => {
    const artist = artistOf.get(release.group_id)
    const page = artist && pageOf(release, artist, pages)
    return page ? [{ release, artist, page }] : []
  })

  const videoIds = [...new Set(found.flatMap(({ page }) => page.videos.map(({ id }) => id)))]
  const { snippets, units } = await ask(videoIds, apiKey)

  const seen = new Set(known.map(({ event_id }) => event_id))
  const result: ReleasePagesResult = {
    pages: pages.length,
    releases: found.length,
    added: [],
    renamed: [],
    videos: 0,
    units,
    slugs: 0,
    clips: 0,
    stages: 0,
    error: wiki.error,
  }
  const rows = found.map(({ release, artist, page }) => {
    // Une vidéo sans jour a été retirée de YouTube.
    const videos = page.videos.flatMap(({ id, label }) => {
      const published_at = snippets.get(id)?.publishedAt
      return published_at ? [{ id, label, published_at }] : []
    })
    result.videos += videos.length
    if (!seen.has(release.id)) result.added.push(`${artist.names[0]} : ${page.name}`)
    return {
      event_id: release.id,
      wiki_page: page.page,
      kind: page.kind,
      title_tracks: page.titleTracks,
      tracks: page.tracks as unknown as Json,
      videos,
      updated_at: now.toISOString(),
    }
  })
  for (let i = 0; i < rows.length; i += 100) {
    const { error } = await supabase
      .from('release_pages')
      .upsert(rows.slice(i, i + 100), { onConflict: 'event_id' })
    if (error) throw new Error(`release_pages : ${error.message}`)
  }

  for (const { release, artist, page } of found) {
    if (!shouldUpgradeTitle(release.title, page.name, artist.names[0])) continue
    const { error } = await supabase
      .from('events')
      .update({ title: page.name })
      .eq('id', release.id)
    if (error) throw new Error(`nom de ${release.title} : ${error.message}`)
    result.renamed.push(`${release.title} → ${page.name}`)
  }
  const pageNames = new Map(found.map(({ release, page }) => [release.id, page.page]))
  result.slugs = await giveAddresses(supabase, pageNames)
  const cited = new Map<string, string[]>()
  for (const { release, page } of found) {
    const ids = page.videos.flatMap(({ id, label }) => (MUSIC_VIDEO.test(label) ? id : []))
    cited.set(release.group_id, [...(cited.get(release.group_id) ?? []), ...ids])
  }
  const clips = await addClips(supabase, apiKey, cited)
  result.clips = clips.count
  result.units += clips.units
  const named = await nameStages(supabase, (ids) => ask(ids, apiKey))
  result.stages = named.count
  result.units += named.units
  return result
}

/**
 * Un clip paru sur une chaîne qu'on ne lit pas : « Next Chapter » de Hearts2Hearts, « Lucid
 * Dream » d'IVE chez Sony au Japon. Il passe par les mêmes contrôles que les autres.
 */
async function addMissingClips(
  supabase: ServiceClient,
  apiKey: string,
  cited: ReadonlyMap<string, readonly string[]>,
): Promise<{ count: number; units: number }> {
  const urlOf = (id: string) => `https://www.youtube.com/watch?v=${id}`
  const urls = [...cited.values()].flat().map(urlOf)
  const known = new Set<string | null>()
  for (let i = 0; i < urls.length; i += 100) {
    const { data, error } = await supabase
      .from('events')
      .select('source_url')
      .in('source_url', urls.slice(i, i + 100))
    if (error) throw new Error(`clips connus : ${error.message}`)
    for (const { source_url } of data) known.add(source_url)
  }
  let count = 0
  let units = 0
  for (const [group_id, ids] of cited) {
    const missing = ids.filter((id) => !known.has(urlOf(id)))
    if (missing.length === 0) continue
    const { items: uploads, units: asked } = await fetchVideosAsUploads(missing, apiKey)
    const added = await scrapeGroup({ id: '', url: '', group_id }, apiKey, supabase, { uploads })
    count += added.inserted
    units += asked + added.units
  }
  return { count, units }
}

/** Garde le titre de la vidéo d'un passage : lui seul dit qui chante, et quoi. */
async function nameStages(
  supabase: ServiceClient,
  ask: (videoIds: string[]) => ReturnType<typeof fetchSnippets>,
): Promise<{ count: number; units: number }> {
  const stages = await fetchAllRows((from, to) =>
    supabase
      .from('events')
      .select('id, stage_url')
      .eq('type', 'music_show')
      .is('stage_title', null)
      .not('stage_url', 'is', null)
      .order('id')
      .range(from, to),
  )
  const idOf = (stage: { stage_url: string | null }) => extractYouTubeId(stage.stage_url) ?? ''
  const { snippets, units } = await ask([...new Set(stages.map(idOf))].filter(Boolean))
  const found = stages.flatMap((stage) => {
    const title = snippets.get(idOf(stage))?.title
    return title ? [{ id: stage.id, stage_title: title.slice(0, 300) }] : []
  })
  for (let i = 0; i < found.length; i += 20) {
    const saved = await Promise.all(
      found
        .slice(i, i + 20)
        .map(({ id, stage_title }) => supabase.from('events').update({ stage_title }).eq('id', id)),
    )
    const failed = saved.find(({ error }) => error)
    if (failed?.error) throw new Error(`titres des passages : ${failed.error.message}`)
  }
  return { count: found.length, units }
}

const ourReleases = (supabase: ServiceClient) =>
  fetchAllRows((from, to) =>
    supabase
      .from('events')
      .select('id, group_id, title, start_at, source_url, apple_music_id, apple_music_world_id')
      .eq('type', 'release')
      .eq('hidden', false)
      .gte('start_at', FIRST_DAY)
      .order('id')
      .range(from, to),
  )

/** « IU — Unknown Person » → `/comeback/iu-unknown-person`. Une adresse donnée ne change plus. */
async function giveAddresses(
  supabase: ServiceClient,
  pageNames: ReadonlyMap<string, string>,
): Promise<number> {
  const releases = await fetchAllRows((from, to) =>
    supabase
      .from('events')
      .select('id, title, groups!inner(slug, name)')
      .eq('type', 'release')
      .eq('hidden', false)
      .is('slug', null)
      .gte('start_at', FIRST_DAY)
      .order('id')
      .range(from, to),
  )
  for (const release of releases) {
    const { slug: groupSlug, name } = release.groups
    const base = buildEventSlug(
      groupSlug,
      addressTitle(release.title, name, pageNames.get(release.id)),
      name,
    )
    const slug = await generateUniqueSlug(base, async (candidate) => {
      const { data, error } = await supabase
        .from('events')
        .select('id')
        .eq('slug', candidate)
        .limit(1)
      if (error) throw new Error(`adresse ${candidate} : ${error.message}`)
      return data.length > 0
    })
    const { error } = await supabase.from('events').update({ slug }).eq('id', release.id)
    if (error) throw new Error(`adresse de ${release.title} : ${error.message}`)
  }
  return releases.length
}

/** « 青春同盟 » ne s'écrit pas dans une adresse : le wiki l'appelle « Seishun Doumei ». */
export function addressTitle(title: string, groupName: string, wikiPage = ''): string {
  const shown = displayEventTitle(title, groupName, null, 'release')
  return slugify(shown) ? shown : wikiPage.replace(/\s*\([^)]*\)$/, '')
}
