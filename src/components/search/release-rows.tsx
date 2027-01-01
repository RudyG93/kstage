import type { Route } from 'next'
import { GroupThumb } from '@/components/events/group-thumb'
import Link from '@/components/ui/link'
import { KIND_LABELS } from '@/lib/discs/kinds'
import type { DiscKind } from '@/lib/discs/merge'
import { dayMonthYear, eventDDay, eventZone, isOut } from '@/lib/events/date'
import { byRelease } from '@/lib/events/grouping'
import { eventHref } from '@/lib/events/href'
import { artistOf, nameInLineup } from '@/lib/events/listen'
import { displayEventTitle } from '@/lib/events/title'
import type { searchAll } from '@/lib/search/queries'
import { useT } from '#i18n'

type FoundRelease = Awaited<ReturnType<typeof searchAll>>['releases'][number]

/** Les sorties trouvées, à venir ou non : le titre, qui chante, le format et le jour. */
export function ReleaseRows({
  releases,
  timeZone,
}: {
  releases: readonly FoundRelease[]
  timeZone: string
}) {
  const t = useT()
  return (
    <ul className="divide-y">
      {byRelease(releases).map((lineup) => {
        const [release] = lineup
        const { groups: group, release_pages: page } = release
        const singers = lineup.length > 1 ? lineup.map(nameInLineup).join(', ') : artistOf(release)
        const kind = page && t(KIND_LABELS[page.kind as DiscKind])
        return (
          <li key={release.id}>
            <Link
              href={eventHref(release) as Route}
              className="hover:bg-secondary/60 flex min-h-[44px] items-center gap-2.5 px-3 py-1.5 transition-colors"
            >
              <GroupThumb name={group.name} imageUrl={group.image_url} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold">
                  {displayEventTitle(release.title, group.name, null, 'release')}
                </span>
                <span className="text-muted-foreground block truncate text-[11px]">
                  {[singers, kind].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="tabular text-muted-foreground shrink-0 text-[11px]">
                {!isOut(release, timeZone) && (
                  <span className="text-primary font-bold">
                    {eventDDay(release, timeZone, t)} ·{' '}
                  </span>
                )}
                {dayMonthYear(release.start_at, t.locale, eventZone(release, timeZone))}
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
