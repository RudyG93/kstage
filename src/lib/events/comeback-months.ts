import type { Route } from 'next'
import { isOut, isTimeTBA, kstDayKey, kstTime24h } from './date'
import { daysApart, type DiscKind } from '@/lib/discs/merge'
import type { MonthDiscs } from '@/lib/discs/queries'
import type { Numbers, Store } from '@/lib/discs/stores'
import { normalize } from '@/lib/scrapers/group-match'
import { eventHref } from './href'
import { artistOf, creditOf, isSameRelease, listenLinks, type ListenLinks } from './listen'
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

function currentMonth(now: Date): YearMonth {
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
  /** « WENDY (Red Velvet) » : le groupe, ou le membre qui sort ce disque seul. */
  artist: string
  /** Une chanson à plusieurs : les autres, dans l'ordre. */
  others: { group: NonNullable<UpcomingEvent['groups']>; artist: string }[]
  /** Un album ne s'attend pas comme un single. */
  kind: DiscKind | null
  /** Sa page : celle du comeback, sinon celle du clip. */
  href: Route | null
  mvSlug: string | null
  /** Le disque lui-même, une fois en ligne. */
  listen: ListenLinks | null
  sourceUrl: string | null
}

type Sold = Pick<
  UpcomingEvent,
  'group_id' | 'title' | 'start_at' | 'apple_music_id' | 'apple_music_world_id'
> & { groups: { name: string } | null }

/** Ce disque-là : même numéro chez Apple Music, ou même titre à trois jours près. */
function sameDisc<T extends MonthDiscs[keyof MonthDiscs][number]>(
  event: Sold,
  discs: readonly T[],
  numberOf: (disc: T) => number | null,
): T[] {
  const ids = [event.apple_music_id, event.apple_music_world_id].filter((id) => id !== null)
  const own = discs.filter((disc) => disc.group_id === event.group_id)
  const known = own.find((disc) => ids.includes(numberOf(disc) ?? 0))
  const title = normalize(
    known?.title ?? creditOf({ title: event.title, groupName: event.groups!.name }).album,
  )
  const day = kstDayKey(event.start_at)
  const twins = own.filter(
    (disc) => normalize(disc.title) === title && daysApart(disc.released_on, day) <= 3,
  )
  return known ? [known, ...twins] : twins
}

/** Son numéro dans chaque boutique : ceux trouvés à sa sortie, puis ceux de la discographie. */
function numbersOf(event: Sold, albums: MonthDiscs['albums']): Numbers {
  const numbers: Numbers = { jp: event.apple_music_id, us: event.apple_music_world_id }
  for (const album of sameDisc(event, albums, (a) => a.album_id)) {
    for (const store of album.stores as Store[]) numbers[store] ??= album.album_id
  }
  return numbers
}

const spotifyIdOf = (event: Sold, listed: MonthDiscs['listed']) =>
  sameDisc(event, listed, (disc) => disc.apple_music_id).find((disc) => disc.spotify_id)?.spotify_id

/** Où écouter cette sortie, depuis ce pays. */
export const listenLinksOf = (
  event: Sold,
  { albums, listed }: MonthDiscs,
  country: string | null,
): ListenLinks | null =>
  listenLinks(
    { title: event.title, groupName: event.groups!.name },
    numbersOf(event, albums),
    country,
    spotifyIdOf(event, listed),
  )

/**
 * Une ligne par sortie : l'album et son clip, parus le même jour ou à un jour
 * près, n'en font qu'une (le titre de l'album, avec un lien vers le clip).
 */
export function buildComebackEntries(
  events: readonly UpcomingEvent[],
  nowIso: string = new Date().toISOString(),
  country: string | null = null,
  discs: MonthDiscs = { albums: [], listed: [] },
  kinds: ReadonlyMap<string, DiscKind> = new Map(),
): ComebackEntry[] {
  const entries: ComebackEntry[] = []
  const withGroup = events.filter((e) => e.groups)
  const listenOf = (e: UpcomingEvent) => listenLinksOf(e, discs, country)
  const toEntry = (e: UpcomingEvent): ComebackEntry => ({
    id: e.id,
    day: kstDayKey(e.start_at),
    time: isTimeTBA(e) ? null : kstTime24h(e.start_at),
    // En vente chez Apple Music : il est sorti, même si personne n'en a donné l'heure.
    isOut: Boolean(listenOf(e)) || isOut(e, 'Asia/Seoul', nowIso),
    title: displayEventTitle(e.title, e.groups?.name, null, e.type),
    group: e.groups!,
    artist: artistOf({ ...e, groups: e.groups! }),
    others: [],
    kind: kinds.get(e.id) ?? null,
    href: e.slug ? (eventHref(e) as Route) : null,
    mvSlug: e.type === 'mv' ? e.slug : null,
    listen: listenOf(e),
    sourceUrl: e.source_url,
  })

  const releases = new Map<ComebackEntry, UpcomingEvent>()
  for (const e of withGroup) {
    if (e.type !== 'release') continue
    const entry = toEntry(e)
    entries.push(entry)
    releases.set(entry, e)
  }
  for (const e of withGroup) {
    if (e.type !== 'mv') continue
    const album = entries.find((entry) => {
      const release = releases.get(entry)
      return (
        release &&
        entry.group.slug === e.groups!.slug &&
        entry.mvSlug === null &&
        isSameRelease(e, release, e.groups!)
      )
    })
    if (album) {
      album.mvSlug = e.slug
      // Le clip est en ligne : la sortie aussi, même si personne n'en a donné l'heure.
      album.isOut ||= isOut(e, 'Asia/Seoul', nowIso)
    } else entries.push(toEntry(e))
  }
  return foldCollabs(entries).sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      (a.time ?? '99').localeCompare(b.time ?? '99') ||
      a.group.name.localeCompare(b.group.name),
  )
}

/** « 2026 Winter With US », chantée par six des nôtres : une sortie, pas six. */
function foldCollabs(entries: readonly ComebackEntry[]): ComebackEntry[] {
  const byPage = Map.groupBy(entries, ({ id, sourceUrl, day }) =>
    sourceUrl ? `${sourceUrl} ${day}` : id,
  )
  return [...byPage.values()].map(([first, ...others]) => ({
    ...first,
    others: others.map(({ group, artist }) => ({ group, artist })),
    mvSlug: first.mvSlug ?? others.find(({ mvSlug }) => mvSlug)?.mvSlug ?? null,
    isOut: first.isOut || others.some(({ isOut }) => isOut),
    listen: first.listen ?? others.find(({ listen }) => listen)?.listen ?? null,
  }))
}
