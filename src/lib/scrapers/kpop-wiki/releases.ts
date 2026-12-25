import { kstDayBounds, kstToUtcISO } from '@/lib/events/date'
import type { ServiceClient } from '@/lib/supabase/service'
import { ingestComebacks, type GroupRef, type ParsedComeback } from '../comeback-ingest'
import { announcementYears, fetchCategoryPages, wikiPageUrl, type WikiPage } from './client'
import { infoboxField, linkTargets, parseWikiDate, stripMarkup } from './wikitext'

/**
 * Sorties annoncées, lues dans « Category:{année} releases ». Une page de
 * sortie est créée à l'annonce et porte artiste, titre et date exacte.
 */

/** Les annonces sont en tête (tri par date de classement) : inutile de lire l'année entière. */
const MAX_PAGES_PER_YEAR = 150

/** Une entrée par artiste crédité. Date floue (« January 2027 ») → rien. */
export function parseRelease(page: WikiPage): ParsedComeback[] {
  const released = infoboxField(page.wikitext, 'released')
  const artistField = infoboxField(page.wikitext, 'artist')
  const day = released ? parseWikiDate(stripMarkup(released)) : null
  if (!day || !artistField) return []

  const [year, month, date] = day.split('-').map(Number)
  // « Toxic Heart (NCT JNJM) » : la parenthèse ne sert qu'à distinguer les pages.
  // Les chevrons de style (« <Love&Pop> Pt.3 ») ressemblent à du code cassé.
  const title = (
    stripMarkup(infoboxField(page.wikitext, 'name') ?? '') ||
    page.title.replace(/\s*\([^)]*\)\s*$/, '')
  ).replace(/[<>]/g, '')

  return linkTargets(artistField).map((artist) => ({
    artist,
    title,
    sourceUrl: wikiPageUrl(page.title),
    startAt: kstToUtcISO(year, month - 1, date),
    status: 'tentative' as const, // jour connu, heure absente du wiki
    imageUrl: null,
  }))
}

export async function scrapeWikiReleases(
  source: { id: string },
  groups: readonly GroupRef[],
  supabase: ServiceClient,
  now: Date = new Date(),
) {
  const fetchErrors: string[] = []
  const all: ParsedComeback[] = []
  let pagesFetched = 0
  for (const year of announcementYears(now)) {
    const { pages, error } = await fetchCategoryPages(`${year} releases`, MAX_PAGES_PER_YEAR)
    if (error) fetchErrors.push(error)
    pagesFetched += pages.length
    all.push(...pages.flatMap(parseRelease))
  }

  const nowIso = now.toISOString()
  // Le robot passe à midi : une sortie du jour, rangée à minuit, compte encore.
  const future = all.filter((e) => e.startAt >= kstDayBounds(nowIso).from)
  const result = await ingestComebacks(future, source.id, groups, supabase, {
    crossSourceDedupeDays: 3,
  })
  if (pagesFetched > 0) {
    await supabase.from('sources').update({ last_scraped_at: nowIso }).eq('id', source.id)
  }
  return { parsed: all.length, future: future.length, ...result, pagesFetched, fetchErrors }
}
