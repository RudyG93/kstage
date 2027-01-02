import { kstDayKey } from '@/lib/events/date'
import { singerOf } from '@/lib/events/listen'
import { buildEventSlug, generateUniqueSlug, slugify } from '@/lib/events/slug'
import { displayEventTitle } from '@/lib/events/title'
import { extractYouTubeId } from '@/lib/events/youtube-id'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'
import type { Json } from '@/types/database'
import { shouldUpgradeTitle } from './comeback-ingest'
import { isItsClip, type Credit } from './fandom-discography'
import { fetchCategoryPages, wikiPageUrl, type WikiPage } from './kpop-wiki/client'
import { ourArtists } from './kpop-wiki/disc-pages'
import { pageOf } from './kpop-wiki/release-match'
import { parseReleasePage } from './kpop-wiki/release-page'
import { newReleases, type NewRelease } from './kpop-wiki/releases'
import { fetchSnippets, fetchVideosAsUploads, scrapeGroup } from './youtube'

/** Les pages /comeback commencent là où nos sources de sorties sont sérieuses. */
const FIRST_DAY = '2026-01-01'
const atMidnight = (day: string) => new Date(`${day}T00:00:00+09:00`).toISOString()
/** Chaque nouvelle sortie demande une adresse, des vidéos, des clips : pas toutes d'un coup. */
const MAX_NEW = 300
/** Une vidéo sort encore des semaines après le disque. */
const STILL_FRESH_DAYS = 60
/** Le wiki en avait 1 823 pour 2026. */
const MAX_PAGES = 4_000

export interface ReleasePagesResult {
  pages: number
  releases: number
  /** Celles que le calendrier n'avait pas. */
  inserted: string[]
  /** Celles dont le wiki a changé le jour. */
  moved: string[]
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
 * Relit les sorties de Kpop Wiki. Celles qui nous manquent entrent au calendrier ; les autres se
 * complètent : titres, morceau principal, vidéos avec leur jour. Une sortie sans nom
 * (« BEGRITZ debut ») prend le sien.
 */
export async function refreshReleasePages(
  supabase: ServiceClient,
  apiKey: string,
  now: Date = new Date(),
  { read = readWiki, ask = fetchSnippets, addClips = addMissingClips } = {},
): Promise<ReleasePagesResult> {
  const [artists, ours, known, wiki] = await Promise.all([
    ourArtists(supabase),
    ourReleases(supabase),
    fetchAllRows((from, to) =>
      supabase.from('release_pages').select('event_id').order('event_id').range(from, to),
    ),
    read(now),
  ])
  const pages = wiki.pages.flatMap((page) => parseReleasePage(page) ?? [])
  const artistOf = new Map(artists.map((artist) => [artist.id, artist]))
  const match = (release: OurRow) => {
    const artist = artistOf.get(release.group_id)
    return { release, artist, page: artist ? pageOf(release, artist, pages) : null }
  }
  const matched = ours.map(match)
  const missing = newReleases(
    pages.filter(({ day }) => day >= FIRST_DAY),
    artists,
    Map.groupBy(matched, ({ release }) => release.group_id),
  )
  // Les plus récentes d'abord : ce sont elles qu'on attend.
  const newest = missing.toSorted((a, b) => b.page.day.localeCompare(a.page.day))
  const entered = await insertReleases(supabase, newest.slice(0, MAX_NEW))
  const found = [...matched, ...entered.map(match)].flatMap(({ release, artist, page }) =>
    artist && page && !release.hidden ? [{ release, artist, page }] : [],
  )

  const videoIds = [...new Set(found.flatMap(({ page }) => page.videos.map(({ id }) => id)))]
  const { snippets, units } = await ask(videoIds, apiKey)

  const seen = new Set(known.map(({ event_id }) => event_id))
  const nameOf = (release: OurRow) =>
    `${artistOf.get(release.group_id)?.names[0]} : ${release.title}`
  const result: ReleasePagesResult = {
    pages: pages.length,
    releases: found.length,
    inserted: entered.map(nameOf),
    moved: [],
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
    const [groupName] = artist.names
    const isRenamed = shouldUpgradeTitle(release.title, page.name, groupName)
    // Le disque d'un membre garde son nom : « Wendy – 4th Mini Album » → « Wendy – Gleam Hour ».
    const singer = singerOf(release.title, { name: groupName, artist_slug: null })
    const title = singer?.isMember ? `${singer.name} – ${page.name}` : page.name
    // Le jour ne vient du wiki que pour les sorties qu'il nous a données, et tant que personne
    // n'en sait l'heure.
    const isMoved =
      release.source_url === wikiPageUrl(page.page) &&
      release.status === 'tentative' &&
      kstDayKey(release.start_at) !== page.day
    if (!isRenamed && !isMoved) continue
    const { error } = await supabase
      .from('events')
      .update({
        ...(isRenamed && { title }),
        ...(isMoved && { start_at: atMidnight(page.day) }),
      })
      .eq('id', release.id)
    if (error) throw new Error(`${release.title} : ${error.message}`)
    if (isRenamed) result.renamed.push(`${release.title} → ${title}`)
    if (isMoved) result.moved.push(`${nameOf(release)} → ${page.day}`)
  }
  const pageNames = new Map(found.map(({ release, page }) => [release.id, page.page]))
  result.slugs = await giveAddresses(supabase, pageNames)
  const cited = new Map<string, Map<string, Credit>>()
  for (const { release, page } of found) {
    const own = cited.get(release.group_id) ?? new Map<string, Credit>()
    cited.set(release.group_id, own)
    const credit = page.artists.length === 1 ? 'alone' : 'together'
    for (const { id, label } of page.videos) if (isItsClip(label)) own.set(id, credit)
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
 * Dream » d'IVE chez Sony au Japon. Il passe par les mêmes contrôles que les autres, mais le wiki a
 * dit à qui il est : « JEONGHAN X JOSHUA 'DREAMSCAPE' » ne nomme pas SEVENTEEN.
 */
async function addMissingClips(
  supabase: ServiceClient,
  apiKey: string,
  cited: ReadonlyMap<string, ReadonlyMap<string, Credit>>,
): Promise<{ count: number; units: number }> {
  const urlOf = (id: string) => `https://www.youtube.com/watch?v=${id}`
  const urls = [...cited.values()].flatMap((clips) => [...clips.keys()]).map(urlOf)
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
  for (const [group_id, clips] of cited) {
    const missing = [...clips.keys()].filter((id) => !known.has(urlOf(id)))
    if (missing.length === 0) continue
    const { items, units: asked } = await fetchVideosAsUploads(missing, apiKey)
    const added = await scrapeGroup({ id: '', url: '', group_id }, apiKey, supabase, {
      uploads: items.map((item) => ({ ...item, credit: clips.get(item.videoId) })),
    })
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

const RELEASE =
  'id, group_id, title, start_at, status, hidden, source_url, apple_music_id, apple_music_world_id'

/** Les masquées aussi : on les connaît, elles ne doivent pas revenir. */
const ourReleases = (supabase: ServiceClient) =>
  fetchAllRows((from, to) =>
    supabase
      .from('events')
      .select(RELEASE)
      .eq('type', 'release')
      .gte('start_at', atMidnight(FIRST_DAY))
      .order('id')
      .range(from, to),
  )
type OurRow = Awaited<ReturnType<typeof ourReleases>>[number]

/** Au calendrier, au jour dit : le wiki ne donne pas l'heure. */
async function insertReleases(
  supabase: ServiceClient,
  missing: readonly NewRelease[],
): Promise<OurRow[]> {
  if (missing.length === 0) return []
  const { data: source } = await supabase
    .from('sources')
    .select('id')
    .eq('type', 'kpop_wiki')
    .throwOnError()
    .single()
  const entered: OurRow[] = []
  for (let i = 0; i < missing.length; i += 100) {
    const { data } = await supabase
      .from('events')
      .insert(
        missing.slice(i, i + 100).map(({ artist, title, page }) => ({
          group_id: artist.id,
          source_id: source.id,
          source_url: wikiPageUrl(page.page),
          type: 'release' as const,
          title,
          start_at: atMidnight(page.day),
          status: 'tentative' as const,
        })),
      )
      .select(RELEASE)
      .throwOnError()
    entered.push(...data)
  }
  return entered
}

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
      .gte('start_at', atMidnight(FIRST_DAY))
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
