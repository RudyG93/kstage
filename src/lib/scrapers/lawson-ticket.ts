import { kstDayKey } from '@/lib/events/date'
import type { ServiceClient } from '@/lib/supabase/service'
import { USER_AGENT } from '@/lib/user-agent'
import { normalize } from './group-match'

// La billetterie des concerts au Japon. Lawson Ticket (ローチケ) laisse lire sa
// recherche aux robots, et donne pour chaque concert son code et ses jours. Les
// deux autres grands, e+ et Ticket Pia : le premier l'interdit, le second fait
// doublon.

const PAUSE_MS = 2_000
/** Le robot est coupé à 300 s : après ce délai, il garde ce qu'il a et s'arrête. */
const BUDGET_MS = 220_000

export interface Listing {
  code: string
  artist: string
  /** « 2026-12-26 » */
  days: string[]
}

const attribute = (tag: string, name: string) =>
  new RegExp(`data-${name}="([^"]*)"`).exec(tag)?.[1] ?? ''

/** Les concerts d'une page de recherche. Les retransmissions au cinéma n'en sont pas. */
export function parseListings(html: string): Listing[] {
  return html
    .split(/class="ResultBox[ "]/)
    .slice(1)
    .filter((box) => /class="category"[^>]*>\s*コンサート\s*</.test(box))
    .flatMap((box) => box.match(/<a\s[^>]*data-lcode="[^"]*"[^>]*>/g) ?? [])
    .map((tag) => ({
      code: attribute(tag, 'lcode'),
      artist: attribute(tag, 'prfname').replaceAll('&amp;', '&'),
      days: attribute(tag, 'prfdate')
        .split(',')
        .map((day) => day.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3')),
    }))
}

/** Le code du concert : l'artiste exact, un de ses jours. */
export function ticketCode(
  concert: { start_at: string; end_at: string | null; names: readonly string[] },
  listings: readonly Listing[],
): string | null {
  const first = kstDayKey(concert.start_at)
  const last = kstDayKey(concert.end_at ?? concert.start_at)
  const names = concert.names.map(normalize)
  return (
    listings.find(
      ({ artist, days }) =>
        names.includes(normalize(artist)) && days.some((day) => day >= first && day <= last),
    )?.code ?? null
  )
}

async function searchLawson(keyword: string): Promise<Listing[]> {
  const res = await fetch(`https://l-tike.com/search/?${new URLSearchParams({ keyword })}`, {
    headers: { 'User-Agent': USER_AGENT },
    // Depuis l'Europe, 15 secondes n'ont pas suffi (2026-12-26).
    signal: AbortSignal.timeout(60_000),
  })
  if (!res.ok) throw new Error(`Lawson Ticket répond ${res.status}`)
  const html = await res.text()
  // « 200 et rien » n'est pas un succès : la page doit être celle de la recherche.
  if (!html.includes('AdvancedSearch')) throw new Error('Lawson Ticket : page inconnue')
  return parseListings(html)
}

export interface TicketResult {
  artists: number
  found: string[]
  waiting: string[]
  error: string | null
}

/** Relie les concerts à venir au Japon à leur page de billetterie. */
export async function linkJapanTickets(
  supabase: ServiceClient,
  { search = searchLawson, pauseMs = PAUSE_MS, budgetMs = BUDGET_MS, now = Date.now() } = {},
): Promise<TicketResult> {
  const { data, error } = await supabase
    .from('events')
    .select('id, title, start_at, end_at, groups!inner(name, name_aliases)')
    .eq('type', 'concert')
    .eq('country', 'Japan')
    .eq('hidden', false)
    .is('ticket_url', null)
    .gte('end_at', new Date(now - 86_400_000).toISOString())
  if (error) throw error

  const result: TicketResult = { artists: 0, found: [], waiting: [], error: null }
  const startedAt = Date.now()
  let asked = 0
  for (const [name, concerts] of Map.groupBy(data, ({ groups }) => groups.name)) {
    // « TXT » se vend sous « TOMORROW X TOGETHER ». Le coréen n'y sert à rien.
    const names = [name, ...concerts[0].groups.name_aliases].filter((n) => /[a-z]/i.test(n))
    try {
      const listings: Listing[] = []
      for (const keyword of names) {
        if (Date.now() - startedAt > budgetMs)
          throw new Error('Lawson Ticket : trop lent, la suite demain')
        if (asked++ > 0) await new Promise((resolve) => setTimeout(resolve, pauseMs))
        listings.push(...(await search(keyword)))
      }
      result.artists += 1
      for (const { id, title, start_at, end_at } of concerts) {
        const code = ticketCode({ start_at, end_at, names }, listings)
        if (!code) {
          result.waiting.push(`${name} : ${title}`)
          continue
        }
        const { error: writeError } = await supabase
          .from('events')
          .update({ ticket_url: `https://l-tike.com/search/?lcd=${code}` })
          .eq('id', id)
        if (writeError) throw writeError
        result.found.push(`${name} : ${title}`)
      }
    } catch (e) {
      result.error = e instanceof Error ? e.message : String(e)
      break
    }
  }
  return result
}
