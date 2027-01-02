import { Fragment } from 'react'
import type { Route } from 'next'
import { Ticket } from 'lucide-react'
import Link from '@/components/ui/link'
import { GroupThumb } from '@/components/events/group-thumb'
import { SourceLink } from '@/components/events/source-link'
import type { ConcertRow } from '@/lib/events/concert-rows'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

/** La salle, avec son plan. « Salle, ville, pays », ou sans la ville si elle est déjà le titre. */
function Place({ row, withCity }: { row: ConcertRow; withCity: boolean }) {
  const t = useT()
  const { map, venue, city, country } = row
  const rest = [withCity && city, country].filter(Boolean).join(', ')
  if (!map) return rest
  return (
    <>
      <a
        href={map}
        target="_blank"
        rel="noopener noreferrer"
        className="hover:text-foreground tap-target underline decoration-dotted underline-offset-4"
      >
        {venue}
        <span className="sr-only"> {t('(map)')}</span>
      </a>
      {rest && `, ${rest}`}
    </>
  )
}

/** « ATEEZ · Zero to All ». À plusieurs, le concert d'abord, puis tous ses artistes, sans en couper. */
function Who({ row: { artists, tour } }: { row: ConcertRow }) {
  const isShared = artists.length > 1
  const names = artists.map((artist, i) => (
    <Fragment key={artist.href}>
      {i > 0 && ', '}
      <Link
        href={artist.href as Route}
        className={cn('underline-offset-4 hover:underline', !isShared && 'font-semibold')}
      >
        {artist.name}
      </Link>
    </Fragment>
  ))
  if (isShared) {
    return (
      <>
        <span className="block truncate text-sm font-semibold">{tour}</span>
        <span className="block text-sm">{names}</span>
      </>
    )
  }
  return (
    <span className="block truncate text-sm">
      {names}
      <span className="text-muted-foreground"> · {tour}</span>
    </span>
  )
}

/**
 * Lignes de concerts. Sur une page groupe (`showGroup={false}`), le lieu passe
 * en titre : le nom du groupe y serait répété à chaque ligne, et celui de la tournée aussi,
 * à moins qu'il y en ait plusieurs (`showTour`).
 */
export function ConcertRows({
  rows,
  showGroup = true,
  showTour = false,
}: {
  rows: readonly ConcertRow[]
  showGroup?: boolean
  showTour?: boolean
}) {
  return (
    <ul className="divide-y">
      {rows.map((row) => (
        <li key={row.id} className="flex items-center gap-3 py-2 pl-3">
          <span className="tabular w-20 shrink-0 text-xs leading-snug font-semibold">
            {row.days}
            <span className="text-faint block text-[11px] font-normal">{row.weekday}</span>
          </span>
          {showGroup && (
            <GroupThumb
              name={row.artists[0].name}
              imageUrl={row.artists[0].image}
              href={row.artists[0].href}
            />
          )}
          <span className="min-w-0 flex-1">
            {showGroup ? (
              <>
                <Who row={row} />
                <span className="text-muted-foreground block text-xs">
                  <Place row={row} withCity />
                </span>
              </>
            ) : (
              <>
                <span className="block truncate text-sm font-semibold">
                  {row.city}
                  {showTour && (
                    <span className="text-muted-foreground font-normal"> · {row.tour}</span>
                  )}
                </span>
                <span className="text-muted-foreground block text-xs">
                  <Place row={row} withCity={false} />
                </span>
              </>
            )}
          </span>
          {row.ticketUrl ? (
            <TicketLink url={row.ticketUrl} row={row} />
          ) : (
            <SourceLink url={row.sourceUrl} className="size-11" />
          )}
        </li>
      ))}
    </ul>
  )
}

function TicketLink({ url, row }: { url: string; row: ConcertRow }) {
  const t = useT()
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('Tickets for {artist} in {city}', {
        artist: row.artists.map(({ name }) => name).join(', '),
        city: row.city ?? '',
      })}
      className="bg-secondary hover:bg-hover mr-3 inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors"
    >
      <Ticket className="size-3.5" aria-hidden />
      <span className="max-sm:sr-only">{t('Tickets')}</span>
    </a>
  )
}
