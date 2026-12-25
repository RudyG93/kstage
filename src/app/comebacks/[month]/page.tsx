import { cache } from 'react'
import type { Metadata, Route } from 'next'
import Link from '@/components/ui/link'
import { notFound } from 'next/navigation'
import { ChevronLeft, ChevronRight, Play } from 'lucide-react'
import { GroupThumb } from '@/components/events/group-thumb'
import { SourceLink } from '@/components/events/source-link'
import { EmptyState } from '@/components/ui/empty-state'
import { Panel } from '@/components/ui/panel'
import {
  buildComebackEntries,
  monthLabel,
  monthSlug,
  neighbours,
  parseMonthSlug,
  type ComebackEntry,
  type YearMonth,
} from '@/lib/events/comeback-months'
import { kstDayKey } from '@/lib/events/date'
import { groupHref } from '@/lib/events/href'
import { getEventsForMonth } from '@/lib/events/queries'
import { useT } from '#i18n'
import { getT } from '@/lib/i18n/server'
import { INTL_LOCALES, type Locale } from '@/lib/i18n/config'

const loadEntries = cache(async (year: number, month: number) =>
  buildComebackEntries(await getEventsForMonth({ year, month, types: ['release', 'mv'] })),
)

/** « ENHYPEN, IU and ATEEZ » : les premiers artistes du mois, sans doublon. */
function leadArtists(entries: readonly ComebackEntry[], locale: Locale): string {
  const names = [...new Set(entries.map((e) => e.group.name))].slice(0, 3)
  return new Intl.ListFormat(locale, { type: 'conjunction' }).format(names)
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ month: string }>
}): Promise<Metadata> {
  const t = await getT()
  const { month } = await params
  const target = parseMonthSlug(month, new Date())
  if (!target) return {}
  const entries = await loadEntries(target.year, target.month)
  const label = monthLabel(target, t.locale)
  return {
    title: t('K-pop comebacks in {month}', { month: label }),
    description:
      entries.length === 0
        ? t('K-pop comebacks announced for {month}, updated daily.', { month: label })
        : t(
            'All {n} k-pop comebacks and new releases in {month}, with {artists}. Dates in Korea time, updated daily.',
            { n: entries.length, month: label, artists: leadArtists(entries, t.locale) },
          ),
    alternates: { canonical: `/comebacks/${month}` },
    // Un mois encore vide n'a rien à offrir à un moteur de recherche.
    ...(entries.length === 0 ? { robots: { index: false, follow: true } } : {}),
  }
}

export default async function ComebackMonthPage({
  params,
}: {
  params: Promise<{ month: string }>
}) {
  const t = await getT()
  const now = new Date()
  const target = parseMonthSlug((await params).month, now)
  if (!target) notFound()

  const entries = await loadEntries(target.year, target.month)
  const { previous, next } = neighbours(target, now)
  // Mois en cours : ce qui arrive d'abord, puis ce qui est sorti, du plus récent
  // au plus ancien.
  const today = kstDayKey(now.toISOString())
  const upcoming = entries.filter((e) => e.day >= today)
  const released = entries.filter((e) => e.day < today)
  const split = upcoming.length > 0 && released.length > 0

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-6">
      <header className="space-y-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-balance">
          {t('K-pop comebacks in {month}', { month: monthLabel(target, t.locale) })}
        </h1>
        <p className="text-muted-foreground text-sm">
          {entries.length === 0
            ? t('Nothing announced yet. This page fills up as agencies share dates.')
            : t.count(
                entries.length,
                '{n} release so far, with {artists}. Dates and times in Korea (KST), updated daily.',
                '{n} releases so far, with {artists}. Dates and times in Korea (KST), updated daily.',
                { artists: leadArtists(entries, t.locale) },
              )}
        </p>
        {entries.length > 0 && (
          <p className="text-muted-foreground text-sm">
            {t('Each date is the online release. The physical album can come later.')}
          </p>
        )}
      </header>

      <MonthPager previous={previous} next={next} />

      {entries.length === 0 && (
        <EmptyState
          title={t('No comebacks yet')}
          description={t('Follow your groups to get a reminder the day before each release.')}
          action={{ label: t('Browse groups'), href: '/groups' }}
        />
      )}
      {split && <h2 className="text-base font-bold">{t('Coming up')}</h2>}
      <DayList entries={upcoming} />
      {split && <h2 className="pt-3 text-base font-bold">{t('Already out')}</h2>}
      <DayList entries={split ? released.toReversed() : released} isPast />

      {entries.length > 8 && <MonthPager previous={previous} next={next} />}
    </div>
  )
}

function MonthPager({ previous, next }: { previous: YearMonth | null; next: YearMonth | null }) {
  const t = useT()
  const linkClass =
    'text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center gap-1 text-sm transition-colors'
  return (
    <nav aria-label={t('Other months')} className="flex justify-between">
      {previous ? (
        <Link href={`/comebacks/${monthSlug(previous)}` as Route} className={linkClass}>
          <ChevronLeft className="size-4" aria-hidden />
          {monthLabel(previous, t.locale)}
        </Link>
      ) : (
        <span />
      )}
      {next && (
        <Link href={`/comebacks/${monthSlug(next)}` as Route} className={linkClass}>
          {monthLabel(next, t.locale)}
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      )}
    </nav>
  )
}

function DayList({
  entries,
  isPast = false,
}: {
  entries: readonly ComebackEntry[]
  /** Un jour passé : tout y est sorti, inutile de l'écrire à chaque ligne. */
  isPast?: boolean
}) {
  const { locale } = useT()
  const byDay = Map.groupBy(entries, (e) => e.day)
  return [...byDay].map(([day, rows]) => (
    <section key={day} className="space-y-1.5">
      <h3 className="text-muted-foreground text-sm font-semibold">
        {new Intl.DateTimeFormat(INTL_LOCALES[locale], {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          timeZone: 'UTC',
        }).format(new Date(`${day}T00:00:00Z`))}
      </h3>
      <Panel>
        <ul className="divide-y">
          {rows.map((entry) => (
            <ComebackRow key={entry.id} entry={entry} isPast={isPast} />
          ))}
        </ul>
      </Panel>
    </section>
  ))
}

function ComebackRow({ entry, isPast }: { entry: ComebackEntry; isPast: boolean }) {
  const t = useT()
  const { group, title, time, isOut, mvSlug, sourceUrl } = entry
  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <GroupThumb name={group.name} imageUrl={group.image_url} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{title}</span>
        <Link
          href={groupHref(group) as Route}
          className="text-muted-foreground hover:text-foreground block truncate text-xs transition-colors"
        >
          {group.name}
        </Link>
      </span>
      {mvSlug && (
        <Link
          href={`/mv/${mvSlug}` as Route}
          aria-label={t('Watch the {title} MV', { title })}
          className="bg-secondary hover:bg-hover inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors"
        >
          <Play className="size-3" aria-hidden />
          {t('MV')}
        </Link>
      )}
      <span className="flex w-[84px] shrink-0 flex-col items-end gap-0.5 text-right">
        {!isPast && (isOut || time) && (
          <span className="tabular text-muted-foreground text-xs">
            {isOut ? t('Out') : `${time} KST`}
          </span>
        )}
        <SourceLink url={sourceUrl} />
      </span>
    </li>
  )
}
