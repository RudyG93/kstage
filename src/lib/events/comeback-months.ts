import type { Route } from 'next'
import { isOut, isTimeTBA, kstDayKey, kstTime24h } from './date'
import type { Disc } from '@/lib/discs/queries'
import { normalize } from '@/lib/scrapers/group-match'
import { creditOf, listenLinks, type ListenLinks } from './listen'
import { displayEventTitle } from './title'
import type { UpcomingEvent } from './queries'
import { INTL_LOCALES, type Locale } from '@/lib/i18n/config'

// Pages « comebacks de {mois} » : adresses, voisins, et fusion album + MV. Pur.

const MONTHS = [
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
] as const

export interface YearMonth {
  year: number
  month: number // 1-12
}

/** Premier mois couvert de façon sérieuse par nos sources de sorties. */
const FIRST_MONTH: YearMonth = { year: 2026, month: 1 }
/** Au-delà, trop peu d'annonces pour faire une page utile. */
const MONTHS_AHEAD = 3

const toIndex = ({ year, month }: YearMonth) => year * 12 + month - 1
const fromIndex = (i: number): YearMonth => ({ year: Math.floor(i / 12), month: (i % 12) + 1 })

export function currentMonth(now: Date): YearMonth {
  const [year, month] = kstDayKey(now.toISOString()).split('-').map(Number)
  return { year, month }
}

/** `{ year: 2027, month: 1 }` ↔ « january-2027 ». */
export function monthSlug({ year, month }: YearMonth): string {
  return `${MONTHS[month - 1]}-${year}`
}

/** Page du mois en cours. `/comebacks` y redirige, au prix d'un aller-retour de plus. */
export function currentMonthPath(): Route {
  return `/comebacks/${monthSlug(currentMonth(new Date()))}` as Route
}

/** « December 2026 », « décembre 2026 ». */
export function monthLabel({ year, month }: YearMonth, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(Date.UTC(year, month - 1))
}

/** `null` si l'adresse n'est pas un mois couvert → 404, pas de page vide à l'infini. */
export function parseMonthSlug(slug: string, now: Date): YearMonth | null {
  const m = /^([a-z]+)-(\d{4})$/.exec(slug)
  const month = m ? MONTHS.indexOf(m[1] as (typeof MONTHS)[number]) + 1 : 0
  if (!m || month === 0) return null
  const parsed = { year: Number(m[2]), month }
  return coveredMonths(now).some((c) => toIndex(c) === toIndex(parsed)) ? parsed : null
}

export function coveredMonths(now: Date): YearMonth[] {
  const from = toIndex(FIRST_MONTH)
  const to = toIndex(currentMonth(now)) + MONTHS_AHEAD
  return Array.from({ length: to - from + 1 }, (_, i) => fromIndex(from + i))
}

export function neighbours(
  target: YearMonth,
  now: Date,
): { previous: YearMonth | null; next: YearMonth | null } {
  const covered = new Set(coveredMonths(now).map(toIndex))
  const pick = (i: number) => (covered.has(i) ? fromIndex(i) : null)
  return { previous: pick(toIndex(target) - 1), next: pick(toIndex(target) + 1) }
}

export interface ComebackEntry {
  id: string
  /** Jour de sortie, « YYYY-MM-DD » en KST. */
  day: string
  /** « 18:00 » KST, `null` si l'heure n'est pas annoncée. */
  time: string | null
  /** Déjà disponible : son heure n'apprend plus rien. */
  isOut: boolean
  title: string
  group: NonNullable<UpcomingEvent['groups']>
  mvSlug: string | null
  /** Le disque lui-même, une fois en ligne. */
  listen: ListenLinks | null
  sourceUrl: string | null
}

const DAY_MS = 86_400_000

/** Sa page Spotify : même numéro chez Apple Music, ou même titre à trois jours près. */
function spotifyIdOf(event: UpcomingEvent, discs: readonly Disc[]): string | null {
  const stores = [event.apple_music_id, event.apple_music_world_id]
  const title = normalize(creditOf({ title: event.title, groupName: event.groups!.name }).album)
  const day = Date.parse(kstDayKey(event.start_at))
  const own = discs.filter((disc) => disc.group_id === event.group_id)
  const disc =
    own.find((d) => d.apple_music_id !== null && stores.includes(d.apple_music_id)) ??
    own.find(
      (d) =>
        normalize(d.title) === title && Math.abs(Date.parse(d.released_on) - day) <= 3 * DAY_MS,
    )
  return disc?.spotify_id ?? null
}

/**
 * Une ligne par sortie : l'album et son clip, parus le même jour ou à un jour
 * près, n'en font qu'une (le titre de l'album, avec un lien vers le clip).
 */
export function buildComebackEntries(
  events: readonly UpcomingEvent[],
  nowIso: string = new Date().toISOString(),
  isInJapan = false,
  discs: readonly Disc[] = [],
): ComebackEntry[] {
  const entries: ComebackEntry[] = []
  const withGroup = events.filter((e) => e.groups)
  const listenOf = (e: UpcomingEvent) =>
    listenLinks(
      { title: e.title, groupName: e.groups!.name },
      { japan: e.apple_music_id, world: e.apple_music_world_id },
      isInJapan,
      spotifyIdOf(e, discs),
    )
  const toEntry = (e: UpcomingEvent): ComebackEntry => ({
    id: e.id,
    day: kstDayKey(e.start_at),
    time: isTimeTBA(e) ? null : kstTime24h(e.start_at),
    // En vente chez Apple Music : il est sorti, même si personne n'en a donné l'heure.
    isOut: Boolean(listenOf(e)) || isOut(e, 'Asia/Seoul', nowIso),
    title: displayEventTitle(e.title, e.groups?.name, null, e.type),
    group: e.groups!,
    mvSlug: e.type === 'mv' ? e.slug : null,
    listen: listenOf(e),
    sourceUrl: e.source_url,
  })

  for (const e of withGroup) if (e.type === 'release') entries.push(toEntry(e))
  for (const e of withGroup) {
    if (e.type !== 'mv') continue
    const day = kstDayKey(e.start_at)
    const album = entries.find(
      (r) =>
        r.group.slug === e.groups!.slug &&
        r.mvSlug === null &&
        Math.abs(Date.parse(r.day) - Date.parse(day)) <= DAY_MS,
    )
    if (album) {
      album.mvSlug = e.slug
      // Le clip est en ligne : la sortie aussi, même si personne n'en a donné l'heure.
      album.isOut ||= isOut(e, 'Asia/Seoul', nowIso)
    } else entries.push(toEntry(e))
  }
  return entries.sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      (a.time ?? '99').localeCompare(b.time ?? '99') ||
      a.group.name.localeCompare(b.group.name),
  )
}
