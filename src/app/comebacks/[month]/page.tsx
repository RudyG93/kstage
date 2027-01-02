import { cache } from 'react'
import type { Metadata, Route } from 'next'
import Link from '@/components/ui/link'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { DateCredit } from '@/components/events/date-credit'
import { MonthReleases } from '@/components/events/month-releases'
import { EmptyState } from '@/components/ui/empty-state'
import { Unbroken } from '@/components/ui/unbroken'
import {
  buildComebackEntries,
  monthLabel,
  monthSlug,
  neighbours,
  parseMonthSlug,
  type ComebackEntry,
} from '@/lib/events/comeback-months'
import type { YearMonth } from '@/lib/events/month'
import { getKindsBetween } from '@/lib/comebacks/queries'
import { kstDayKey } from '@/lib/events/date'
import { getEventsForMonth } from '@/lib/events/queries'
import { getFollowedReach } from '@/lib/follows/soloists'
import { useT } from '#i18n'
import { getDiscsBetween } from '@/lib/discs/queries'
import { getT } from '@/lib/i18n/server'
import type { Locale } from '@/lib/i18n/config'

const loadEntries = cache(async (year: number, month: number) => {
  const first = Date.UTC(year, month - 1, 1)
  const dayKey = (offset: number) =>
    new Date(first + offset * 86_400_000).toISOString().slice(0, 10)
  const [events, visitor, discs, kinds] = await Promise.all([
    getEventsForMonth({ year, month, types: ['release', 'mv'] }),
    headers(),
    // Un peu avant et un peu après : tout le monde ne date pas un disque du même jour.
    getDiscsBetween(dayKey(-3), dayKey(34)),
    getKindsBetween(dayKey(0), dayKey(30)),
  ])
  const country = visitor.get('x-vercel-ip-country')
  return buildComebackEntries(events, undefined, country, discs, kinds)
})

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

  const [entries, followed] = await Promise.all([
    loadEntries(target.year, target.month),
    getFollowedReach(),
  ])
  const mine = entries.filter(({ singers }) => singers.some(({ id }) => followed.has(id)))
  const { previous, next } = neighbours(target, now)

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-6">
      <header className="space-y-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-balance">
          <Unbroken
            text={t('K-pop comebacks in {month}', { month: monthLabel(target, t.locale) })}
          />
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
      {entries.length > 0 && (
        <MonthReleases
          entries={entries}
          today={kstDayKey(now.toISOString())}
          mine={followed.size > 0 ? mine.map(({ id }) => id) : null}
        />
      )}

      {entries.length > 8 && <MonthPager previous={previous} next={next} isAgain />}
      {entries.length > 0 && <DateCredit of="releases" />}
    </div>
  )
}

function MonthPager({
  previous,
  next,
  isAgain = false,
}: {
  previous: YearMonth | null
  next: YearMonth | null
  /** En bas de page, les mêmes liens : pas deux menus du même nom pour qui écoute la page. */
  isAgain?: boolean
}) {
  const t = useT()
  const Links = isAgain ? 'div' : 'nav'
  const linkClass =
    'text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center gap-1 text-sm transition-colors'
  return (
    <Links aria-label={isAgain ? undefined : t('Other months')} className="flex justify-between">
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
    </Links>
  )
}
