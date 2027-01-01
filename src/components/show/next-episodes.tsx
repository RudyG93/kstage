import type { Route } from 'next'
import Image from 'next/image'
import Link from '@/components/ui/link'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { kstDayKey, shortDate, weekdayAndTime } from '@/lib/events/date'
import { getUpcomingLineupSizes } from '@/lib/events/queries'
import { getShowSchedule } from '@/lib/events/show-schedule'
import { isDoubtful, nextEpisodes } from '@/lib/events/show-slots'
import { getT } from '@/lib/i18n/server'
import { getViewerTimeZone } from '@/lib/profiles/timezone'
import { SHOW_DESCRIPTORS } from '@/lib/scrapers/music-shows/types'

/**
 * Le prochain rendez-vous de chaque émission. Les diffuseurs publient leur
 * programme un à trois jours avant, et s'arrêtent plusieurs semaines en fin
 * d'année : sans le dire, la page semblait incomplète.
 */
export async function NextEpisodes() {
  const [t, timeZone, schedule, sizes] = await Promise.all([
    getT(),
    getViewerTimeZone(),
    getShowSchedule(),
    getUpcomingLineupSizes(),
  ])

  return (
    <Panel>
      <PanelHeader label={t('Next episodes')} />
      <ul className="divide-y">
        {nextEpisodes(schedule).map(({ showId, startAt, status, onBreak }) => {
          const show = SHOW_DESCRIPTORS.find((s) => s.id === showId)!
          const day = kstDayKey(startAt)
          const artists = sizes.get(`${show.displayName}|${day}`) ?? 0
          const date = shortDate(startAt, t.locale, timeZone)
          const row = (
            <>
              <Image
                src={show.iconUrl}
                alt=""
                width={36}
                height={36}
                unoptimized
                className="size-9 shrink-0 rounded-lg object-cover"
                aria-hidden
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{show.displayName}</span>
                <span className="text-muted-foreground block truncate text-xs">
                  {artists > 0
                    ? t.count(artists, '{n} artist announced', '{n} artists announced')
                    : onBreak
                      ? t('On break')
                      : isDoubtful({ status, start_at: startAt })
                        ? t('To be confirmed')
                        : t('Line-up usually out the day before')}
                </span>
              </span>
              <span className="tabular shrink-0 text-right">
                <span className="block text-sm font-medium">
                  {onBreak ? t('Back {date}', { date }) : date}
                </span>
                <span className="text-muted-foreground block text-xs">
                  {onBreak ? t('at the earliest') : weekdayAndTime(startAt, t.locale, timeZone)}
                </span>
              </span>
            </>
          )
          const className = 'flex min-h-14 items-center gap-3 px-3 py-2'
          return (
            <li key={showId}>
              {artists > 0 ? (
                <Link
                  href={`/show/${showId}/${day}` as Route}
                  className={`hover:bg-hover transition-colors ${className}`}
                >
                  {row}
                </Link>
              ) : (
                <div className={className}>{row}</div>
              )}
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
