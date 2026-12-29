import type { Route } from 'next'
import { Ticket } from 'lucide-react'
import Link from '@/components/ui/link'
import { GroupThumb } from '@/components/events/group-thumb'
import { SourceLink } from '@/components/events/source-link'
import { mapsUrl, type Concert } from '@/lib/events/concerts'
import { dayRange, formatKst } from '@/lib/events/date'
import { groupHref } from '@/lib/events/href'
import { useT } from '#i18n'
import type { Locale } from '@/lib/i18n/config'
import { countryName } from '@/lib/i18n/country'

/** « Tokyo — Zero to All » → « Zero to All » : la ville a déjà sa place dans la ligne. */
function tourOf({ title, city }: Concert): string {
  const prefix = `${city} — `
  return title.startsWith(prefix) ? title.slice(prefix.length) : title
}

const tourHref = ({ groups }: Concert) => `${groupHref(groups)}#tour-dates`

/** « Singapore, Singapore », « Hong Kong, Hong Kong » : une fois suffit. */
function countryUnlessCity(city: string | null, country: string | null, locale: Locale) {
  return country && country !== city ? countryName(country, locale) : null
}

/** La salle, avec son plan. « Salle, ville, pays », ou sans la ville si elle est déjà le titre. */
function Place({ concert, withCity }: { concert: Concert; withCity: boolean }) {
  const t = useT()
  const { venue, city, country } = concert
  const map = mapsUrl(concert)
  const rest = [withCity && city, countryUnlessCity(city, country, t.locale)]
    .filter(Boolean)
    .join(', ')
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
  concerts,
  showGroup = true,
}: {
  concerts: readonly Concert[]
  showGroup?: boolean
}) {
  const { locale } = useT()
  return (
    <ul className="divide-y">
      {concerts.map((concert) => (
        <li key={concert.id} className="flex items-center gap-3 py-2 pl-3">
          <span className="tabular w-20 shrink-0 text-xs leading-snug font-semibold">
            {dayRange(concert.start_at, concert.end_at, locale)}
            <span className="text-faint block text-[11px] font-normal">
              {formatKst(concert.start_at, locale, { weekday: 'short' })}
            </span>
          </span>
          {showGroup && (
            <GroupThumb
              name={concert.groups.name}
              imageUrl={concert.groups.image_url}
              href={tourHref(concert)}
            />
          )}
          <span className="min-w-0 flex-1">
            {showGroup ? (
              <>
                <span className="block truncate text-sm">
                  <Link
                    href={tourHref(concert) as Route}
                    className="font-semibold underline-offset-4 hover:underline"
                  >
                    {concert.groups.name}
                  </Link>
                  <span className="text-muted-foreground"> · {tourOf(concert)}</span>
                </span>
                <span className="text-muted-foreground block text-xs">
                  <Place concert={concert} withCity />
                </span>
              </>
            ) : (
              <>
                <span className="block truncate text-sm font-semibold">{concert.city}</span>
                <span className="text-muted-foreground block text-xs">
                  <Place concert={concert} withCity={false} />
                </span>
              </>
            )}
          </span>
          {concert.ticket_url ? (
            <TicketLink url={concert.ticket_url} concert={concert} />
          ) : (
            <SourceLink url={concert.source_url} className="size-11" />
          )}
        </li>
      ))}
    </ul>
  )
}

function TicketLink({ url, concert }: { url: string; concert: Concert }) {
  const t = useT()
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('Tickets for {artist} in {city}', {
        artist: concert.groups.name,
        city: concert.city ?? '',
      })}
      className="bg-secondary hover:bg-hover mr-3 inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors"
    >
      <Ticket className="size-3.5" aria-hidden />
      <span className="max-sm:sr-only">{t('Tickets')}</span>
    </a>
  )
}
