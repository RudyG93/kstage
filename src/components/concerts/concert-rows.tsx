import type { Route } from 'next'
import { Ticket } from 'lucide-react'
import Link from '@/components/ui/link'
import { GroupThumb } from '@/components/events/group-thumb'
import { SourceLink } from '@/components/events/source-link'
import type { ConcertRow } from '@/lib/events/concert-rows'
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

/**
 * Lignes de concerts. Sur une page groupe (`showGroup={false}`), le lieu passe
 * en titre : le nom du groupe et la tournée y seraient répétés à chaque ligne.
 */
export function ConcertRows({
  rows,
  showGroup = true,
}: {
  rows: readonly ConcertRow[]
  showGroup?: boolean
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
            <GroupThumb name={row.artist.name} imageUrl={row.artist.image} href={row.artist.href} />
          )}
          <span className="min-w-0 flex-1">
            {showGroup ? (
              <>
                <span className="block truncate text-sm">
                  <Link
                    href={row.artist.href as Route}
                    className="font-semibold underline-offset-4 hover:underline"
                  >
                    {row.artist.name}
                  </Link>
                  <span className="text-muted-foreground"> · {row.tour}</span>
                </span>
                <span className="text-muted-foreground block text-xs">
                  <Place row={row} withCity />
                </span>
              </>
            ) : (
              <>
                <span className="block truncate text-sm font-semibold">{row.city}</span>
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
        artist: row.artist.name,
        city: row.city ?? '',
      })}
      className="bg-secondary hover:bg-hover mr-3 inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors"
    >
      <Ticket className="size-3.5" aria-hidden />
      <span className="max-sm:sr-only">{t('Tickets')}</span>
    </a>
  )
}
