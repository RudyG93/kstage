import type { Route } from 'next'
import Link from '@/components/ui/link'
import { GroupThumb } from '@/components/events/group-thumb'
import { SourceLink } from '@/components/events/source-link'
import type { Concert } from '@/lib/events/concerts'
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

/** « Singapore, Singapore », « Hong Kong, Hong Kong » : une fois suffit. */
function countryUnlessCity(city: string | null, country: string | null, locale: Locale) {
  return country && country !== city ? countryName(country, locale) : null
}

function placeOf({ venue, city, country }: Concert, locale: Locale): string {
  return [venue, city, countryUnlessCity(city, country, locale)].filter(Boolean).join(', ')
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
          <span className="tabular w-[72px] shrink-0 text-xs leading-snug font-semibold">
            {dayRange(concert.start_at, concert.end_at, locale)}
            <span className="text-faint block text-[11px] font-normal">
              {formatKst(concert.start_at, locale, { weekday: 'short' })}
            </span>
          </span>
          {showGroup && (
            <GroupThumb name={concert.groups.name} imageUrl={concert.groups.image_url} />
          )}
          <span className="min-w-0 flex-1">
            {showGroup ? (
              <>
                <span className="block truncate text-sm">
                  <Link
                    href={`${groupHref(concert.groups)}#tour-dates` as Route}
                    className="font-semibold underline-offset-4 hover:underline"
                  >
                    {concert.groups.name}
                  </Link>
                  <span className="text-muted-foreground"> · {tourOf(concert)}</span>
                </span>
                <span className="text-muted-foreground block text-xs">
                  {placeOf(concert, locale)}
                </span>
              </>
            ) : (
              <>
                <span className="block truncate text-sm font-semibold">{concert.city}</span>
                <span className="text-muted-foreground block truncate text-xs">
                  {[concert.venue, countryUnlessCity(concert.city, concert.country, locale)]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </>
            )}
          </span>
          <SourceLink url={concert.source_url} compact />
        </li>
      ))}
    </ul>
  )
}
