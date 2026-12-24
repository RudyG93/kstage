/**
 * kpop.fandom.com (Kpop Wiki) par son API publique. Une requête rend jusqu'à
 * 50 pages AVEC leur contenu. Contenu sous licence CC BY-SA : afficher la
 * source avec un lien partout où il sert (pages /comebacks et /concerts).
 */
import { USER_AGENT } from '@/lib/user-agent'

const API = 'https://kpop.fandom.com/api.php'
const HEADERS = {
  'user-agent': USER_AGENT,
  accept: 'application/json',
}
const PAGE_SIZE = 50

export interface WikiPage {
  title: string
  wikitext: string
}

interface ApiResponse {
  continue?: { gcmcontinue?: string }
  query?: {
    pages?: { title: string; revisions?: { slots?: { main?: { content?: string } } }[] }[]
  }
}

export function wikiPageUrl(title: string): string {
  return `https://kpop.fandom.com/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`
}

/** Pages d'une catégorie, les plus récemment classées d'abord. */
export async function fetchCategoryPages(
  category: string,
  maxPages: number,
): Promise<{ pages: WikiPage[]; error: string | null }> {
  const pages: WikiPage[] = []
  let cursor: string | undefined
  do {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      generator: 'categorymembers',
      gcmtitle: `Category:${category}`,
      gcmtype: 'page',
      gcmsort: 'timestamp',
      gcmdir: 'desc',
      gcmlimit: String(PAGE_SIZE),
      prop: 'revisions',
      rvprop: 'content',
      rvslots: 'main',
      ...(cursor ? { gcmcontinue: cursor } : {}),
    })
    const res = await fetch(`${API}?${params}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(20_000),
    })
    if (!res.ok) return { pages, error: `kpop.fandom « ${category} » → HTTP ${res.status}` }
    const data = (await res.json()) as ApiResponse
    for (const p of data.query?.pages ?? []) {
      pages.push({ title: p.title, wikitext: p.revisions?.[0]?.slots?.main?.content ?? '' })
    }
    cursor = data.continue?.gcmcontinue
  } while (cursor && pages.length < maxPages)
  return { pages, error: null }
}

/** Années à lire : la courante, plus la suivante dès l'automne (annonces de janvier). */
export function announcementYears(now: Date): number[] {
  const year = now.getUTCFullYear()
  return now.getUTCMonth() >= 8 ? [year, year + 1] : [year]
}
