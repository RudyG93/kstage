import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'
import { coveredMonths, monthSlug } from '@/lib/events/comeback-months'
import { countriesOf } from '@/lib/events/concerts'
import { kstDayKey } from '@/lib/events/date'
import { SHOW_ID_BY_TITLE } from '@/lib/scrapers/music-shows/types'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { createPublicClient } from '@/lib/supabase/public'

// Regénéré au plus 1×/jour — sinon le sitemap fige au build.
export const revalidate = 86400

// Sitemap programmatique : ~940 pages (groupes, MVs, artistes) exposées aux
// moteurs — le levier d'acquisition passive n°1 (recherches « {groupe}
// comeback 2026 »). Exclusions : groupes solo (redirect 308 vers /artists) et membres non canoniques
// (redirect) — un sitemap ne doit pas lister de redirections.

/** Toutes les pages à montrer aux moteurs. Lève si une seule lecture échoue. */
async function readPages() {
  const supabase = createPublicClient()
  // Gate de confiance : les groupes `candidate` (identité
  // ambiguë) sont noindexés → ils ne doivent pas non plus être sitemappés.
  // Même correction pour les pre-debut (noindexés depuis toujours mais
  // sitemappés — incohérence historique).
  const today = new Date().toISOString().slice(0, 10)
  const [bands, clips, people, stages, concerts, releases] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('groups')
        .select('slug')
        .eq('is_solo', false)
        .neq('confidence', 'candidate')
        .or(`debut_date.is.null,debut_date.lte.${today}`)
        .order('id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('events')
        .select('slug, updated_at, groups!inner(confidence)')
        .eq('type', 'mv')
        .not('slug', 'is', null)
        .eq('hidden', false)
        .neq('groups.confidence', 'candidate')
        .order('id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('members')
        .select('slug')
        .not('slug', 'is', null)
        .is('canonical_id', null)
        .order('id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('events')
        .select('title, start_at')
        .eq('type', 'music_show')
        .eq('hidden', false)
        .order('id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('events')
        .select('country')
        .eq('type', 'concert')
        .eq('hidden', false)
        .gte('start_at', new Date().toISOString())
        .order('id')
        .range(from, to),
    ),
    // Celles dont on a les titres ou les vidéos : les autres ne disent qu'une date.
    fetchAllRows((from, to) =>
      supabase
        .from('release_pages')
        .select('event_id')
        .or('tracks.neq.[],videos.neq.[]')
        .order('event_id')
        .range(from, to),
    ).then(async (pages) => {
      const known = new Set(pages.map(({ event_id }) => event_id))
      const releases = await fetchAllRows((from, to) =>
        supabase
          .from('events')
          .select('id, slug, updated_at, groups!inner(confidence)')
          .eq('type', 'release')
          .eq('hidden', false)
          .not('slug', 'is', null)
          .neq('groups.confidence', 'candidate')
          .order('id')
          .range(from, to),
      )
      return releases.filter(({ id }) => known.has(id))
    }),
  ])
  return { bands, clips, people, stages, concerts, releases }
}

const NOTHING: Awaited<ReturnType<typeof readPages>> = {
  bands: [],
  clips: [],
  people: [],
  stages: [],
  concerts: [],
  releases: [],
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Une lecture ratée garde le plan de la veille, plutôt qu'un plan à moitié vide. Sauf pendant la
  // construction du site, où il n'y a pas de veille : elle ne doit pas dépendre de la base.
  const { bands, clips, people, stages, concerts, releases } = await readPages().catch(
    (error: unknown) => {
      if (process.env.NEXT_PHASE === 'phase-production-build') return NOTHING
      throw error
    },
  )
  const countrySlugs = countriesOf(concerts).map((c) => c.slug)

  const statics: MetadataRoute.Sitemap = [
    '',
    '/calendar',
    '/groups',
    '/mvs',
    '/search',
    '/shows',
    '/concerts',
    ...coveredMonths(new Date()).map((m) => `/comebacks/${monthSlug(m)}`),
    ...countrySlugs.map((slug) => `/concerts/${slug}`),
  ].map((path) => ({ url: `${SITE_URL}${path}` }))
  const groups: MetadataRoute.Sitemap = bands.map((g) => ({
    url: `${SITE_URL}/groups/${g.slug}`,
  }))
  // lastModified seulement là où une vraie colonne existe (events.updated_at) —
  // ne pas mentir aux moteurs avec new Date().
  const mvs: MetadataRoute.Sitemap = clips.map((e) => ({
    url: `${SITE_URL}/mv/${e.slug}`,
    ...(e.updated_at ? { lastModified: new Date(e.updated_at) } : {}),
  }))
  const artists: MetadataRoute.Sitemap = people.map((m) => ({
    url: `${SITE_URL}/artists/${m.slug}`,
  }))
  // Pages épisode /show/[show]/[day] (absentes du sitemap depuis leur création
  // — audit 2026-08-20) : un event music_show par passage → dédup par
  // (show, jour KST), même mapping titre→id que la page (episodeHref).
  const episodeUrls = new Set<string>()
  for (const e of stages) {
    const showId = e.title ? SHOW_ID_BY_TITLE[e.title] : undefined
    if (showId && e.start_at) episodeUrls.add(`${SITE_URL}/show/${showId}/${kstDayKey(e.start_at)}`)
  }
  const episodes: MetadataRoute.Sitemap = [...episodeUrls].map((url) => ({ url }))

  const comebacks: MetadataRoute.Sitemap = releases.map((e) => ({
    url: `${SITE_URL}/comeback/${e.slug}`,
    ...(e.updated_at ? { lastModified: new Date(e.updated_at) } : {}),
  }))

  return [...statics, ...groups, ...mvs, ...artists, ...episodes, ...comebacks]
}
