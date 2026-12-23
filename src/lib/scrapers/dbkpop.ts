/**
 * 3ᵉ source de comebacks annoncés : l'article mensuel de dbkpop.com
 * (« January 2027 K-Pop Comebacks and Debuts »), un tableau HTML tenu à la main.
 *
 * Pourquoi (2026-12-23) : le calendrier n'avait AUCUNE sortie à venir.
 * kpopofficial n'en listait que 2 pour janvier et la page Wikipedia de l'année
 * suivante n'existait pas encore ; dbkpop en avait 15 (IU, ZEROBASEONE, ONF…).
 *
 * Limite connue : le site n'a rien publié de ce type entre août 2024 et
 * décembre 2026. C'est un renfort, jamais la source principale — pas d'article
 * pour un mois donné n'est donc PAS une erreur. robots.txt : autorisé.
 */
import * as cheerio from 'cheerio'
import { kstDayKey, kstToUtcISO } from '@/lib/events/date'
import type { ServiceClient } from '@/lib/supabase/service'
import { ingestComebacks, type GroupRef, type ParsedComeback } from './comeback-ingest'

const BASE_URL = 'https://dbkpop.com'
const HEADERS = { 'user-agent': 'KStageBot/0.1 (+https://kstage.vercel.app)' }
/** Mois courant + les deux suivants : les annonces vont rarement plus loin. */
const MONTHS_AHEAD = 2

const MONTH_NAMES = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]

/** Slugs WordPress des articles mensuels à chercher, à partir du mois KST courant. */
export function monthlyPostSlugs(now: Date): string[] {
  const [year, month] = kstDayKey(now.toISOString()).split('-').map(Number)
  return Array.from({ length: MONTHS_AHEAD + 1 }, (_, i) => {
    const m = month - 1 + i
    return `${MONTH_NAMES[m % 12]}-${year + Math.floor(m / 12)}-k-pop-comebacks-and-debuts`
  })
}

/**
 * Titre d'une ligne. Sans nom d'album, on reprend les deux formes provisoires
 * que `isUntitledRelease` reconnaît : dès qu'une source donne le vrai nom, il
 * remplace le provisoire.
 */
function releaseTitle(artist: string, album: string, song: string, albumType: string): string {
  if (album) return album
  if (song) return song
  return albumType ? `${artist} ${albumType}` : `${artist} Comeback Coming Soon`
}

/** Parse pur du tableau. Colonnes repérées par leur EN-TÊTE, pas leur position. */
export function parseDbkpopTable(html: string, pageUrl: string): ParsedComeback[] {
  const $ = cheerio.load(html)
  const out: ParsedComeback[] = []
  const seen = new Set<string>()

  for (const table of $('table').toArray()) {
    const headers = $(table)
      .find('thead th')
      .toArray()
      .map((th) => $(th).text().trim().toLowerCase())
    const col = (name: string) => headers.indexOf(name)
    if (col('date') === -1 || col('artist') === -1) continue

    for (const tr of $(table).find('tbody tr').toArray()) {
      const cells = $(tr)
        .find('td')
        .toArray()
        .map((td) => $(td).text().replace(/\s+/g, ' ').trim())
      const cell = (name: string) => cells[col(name)] ?? ''

      const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cell('date'))
      const artist = cell('artist')
      if (!date || !artist) continue

      // Une ligne = un artiste à une date. Le titre n'entre PAS dans la clé :
      // il change quand le label révèle le nom de l'album.
      const key = artist
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '')
      const sourceUrl = `${pageUrl}#${date[0]}_${key}`
      if (seen.has(sourceUrl)) continue
      seen.add(sourceUrl)

      out.push({
        artist,
        title: releaseTitle(artist, cell('album title'), cell('song title'), cell('album type')),
        sourceUrl,
        startAt: kstToUtcISO(Number(date[1]), Number(date[2]) - 1, Number(date[3])),
        status: 'tentative', // jour connu, heure jamais donnée par cette source
        imageUrl: null,
      })
    }
  }
  return out
}

export interface DbkpopScrapeResult {
  parsed: number
  future: number
  matched: number
  inserted: number
  skipped: number
  pagesFetched: number
  fetchErrors: string[]
}

/** Fetch + parse + ingest (futur seulement). Symétrique de scrapeWikipediaReleases. */
export async function scrapeDbkpop(
  source: { id: string },
  groups: readonly GroupRef[],
  supabase: ServiceClient,
  now: Date = new Date(),
): Promise<DbkpopScrapeResult> {
  const fetchErrors: string[] = []
  const all: ParsedComeback[] = []
  let pagesFetched = 0

  for (const slug of monthlyPostSlugs(now)) {
    // L'URL contient la date de publication, imprévisible : l'API publique de
    // WordPress la donne à partir du slug (liste vide = article pas encore écrit).
    const lookupUrl = `${BASE_URL}/wp-json/wp/v2/posts?slug=${slug}&_fields=link`
    const lookup = await fetch(lookupUrl, { headers: HEADERS })
    if (!lookup.ok) {
      fetchErrors.push(`${lookupUrl} → HTTP ${lookup.status}`)
      continue
    }
    const posts: unknown = await lookup.json()
    const link = Array.isArray(posts) ? (posts[0] as { link?: unknown } | undefined)?.link : null
    if (typeof link !== 'string' || !link.startsWith(`${BASE_URL}/`)) continue

    const page = await fetch(link, { headers: HEADERS })
    if (!page.ok) {
      fetchErrors.push(`${link} → HTTP ${page.status}`)
      continue
    }
    pagesFetched++
    all.push(...parseDbkpopTable(await page.text(), link))
  }

  const nowIso = now.toISOString()
  const future = all.filter((e) => e.startAt >= nowIso)
  const result = await ingestComebacks(future, source.id, groups, supabase, {
    crossSourceDedupeDays: 3,
  })

  await supabase.from('sources').update({ last_scraped_at: nowIso }).eq('id', source.id)

  return { parsed: all.length, future: future.length, ...result, pagesFetched, fetchErrors }
}
