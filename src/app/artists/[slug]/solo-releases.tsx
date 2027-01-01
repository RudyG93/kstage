import type { Route } from 'next'
import Link from '@/components/ui/link'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { KIND_LABELS } from '@/lib/discs/kinds'
import type { DiscKind } from '@/lib/discs/merge'
import { dayMonthYear, eventZone } from '@/lib/events/date'
import type { getSoloReleases } from '@/lib/events/queries'
import { displayEventTitle } from '@/lib/events/title'
import { useT } from '#i18n'

/** Ce qu'il a sorti seul : « Dang » est chez Stray Kids, et sur la page de Hyunjin. */
export function SoloReleases({
  releases,
  groupName,
  timeZone,
}: {
  releases: Awaited<ReturnType<typeof getSoloReleases>>
  groupName: string
  timeZone: string
}) {
  const t = useT()
  if (releases.length === 0) return null
  return (
    <Panel>
      <PanelHeader label={t('Solo releases')} />
      <ul className="divide-y">
        {releases.map((release) => {
          const kind = release.release_pages?.kind as DiscKind | undefined
          const day = dayMonthYear(release.start_at, t.locale, eventZone(release, timeZone))
          return (
            <li key={release.id}>
              <Link
                href={`/comeback/${release.slug}` as Route}
                className="hover:bg-hover flex min-h-11 items-center justify-between gap-3 px-3 py-2 transition-colors"
              >
                <span className="truncate text-sm font-semibold">
                  {displayEventTitle(release.title, groupName, null, 'release')}
                </span>
                <span className="text-muted-foreground shrink-0 text-xs">
                  {[kind && t(KIND_LABELS[kind]), day].filter(Boolean).join(' · ')}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
