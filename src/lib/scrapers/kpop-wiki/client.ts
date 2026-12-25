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

/** L'en-tête d'une page (fiche et présentation) et ses catégories. */
export interface WikiLead {
  title: string
  wikitext: string
  categories: string[]
}

interface LeadResponse {
  continue?: Record<string, string>
  query?: {
    normalized?: { from: string; to: string }[]
    redirects?: { from: string; to: string }[]
    pages?: {
      title: string
      missing?: boolean
      revisions?: { slots?: { main?: { content?: string } } }[]
      categories?: { title: string }[]
    }[]
  }
}

/**
 * Les pages demandées par leur titre, redirections suivies : « NWH:I » rend
 * « OF'CORE ». Clé = le titre DEMANDÉ. Une page absente n'est pas rendue.
 */
export async function fetchLeads(titles: readonly string[]): Promise<Map<string, WikiLead>> {
  const found = new Map<string, WikiLead>()
  for (let i = 0; i < titles.length; i += PAGE_SIZE) {
    const batch = titles.slice(i, i + PAGE_SIZE)
    const pages = new Map<string, WikiLead>()
    const renamed = new Map<string, string>()
    let next: Record<string, string> | undefined = {}
    while (next) {
      const params = new URLSearchParams({
        action: 'query',
        format: 'json',
        formatversion: '2',
        redirects: '1',
        prop: 'revisions|categories',
        rvprop: 'content',
        rvslots: 'main',
        rvsection: '0',
        cllimit: '500',
        titles: batch.join('|'),
        ...next,
      })
      const res = await fetch(`${API}?${params}`, {
        headers: HEADERS,
        signal: AbortSignal.timeout(20_000),
      })
      if (!res.ok) throw new Error(`kpop.fandom → HTTP ${res.status}`)
      const data = (await res.json()) as LeadResponse
      for (const { from, to } of [
        ...(data.query?.normalized ?? []),
        ...(data.query?.redirects ?? []),
      ])
        renamed.set(from, to)
      // Une réponse coupée rend la même page en plusieurs fois : on complète.
      for (const page of data.query?.pages ?? []) {
        if (page.missing) continue
        const lead = pages.get(page.title) ?? { title: page.title, wikitext: '', categories: [] }
        lead.wikitext ||= page.revisions?.[0]?.slots?.main?.content ?? ''
        lead.categories.push(
          ...(page.categories ?? []).map((c) => c.title.replace(/^Category:/, '')),
        )
        pages.set(page.title, lead)
      }
      next = data.continue
    }
    for (const asked of batch) {
      let title = asked
      for (let hop = 0; hop < 4 && renamed.has(title); hop++) title = renamed.get(title)!
      const lead = pages.get(title)
      if (lead) found.set(asked, lead)
    }
  }
  return found
}

/** Années à lire : la courante, plus la suivante dès l'automne (annonces de janvier). */
export function announcementYears(now: Date): number[] {
  const year = now.getUTCFullYear()
  return now.getUTCMonth() >= 8 ? [year, year + 1] : [year]
}
