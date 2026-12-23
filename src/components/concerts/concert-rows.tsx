import type { Route } from 'next'
import Link from '@/components/ui/link'
import { GroupThumb } from '@/components/events/group-thumb'
import { SourceLink } from '@/components/events/source-link'
import type { Concert } from '@/lib/events/concerts'
import { dayRange, formatKst } from '@/lib/events/date'
import { groupHref } from '@/lib/events/href'

/** « Tokyo — Zero to All » → « Zero to All » : la ville a déjà sa place dans la ligne. */
function tourOf({ title, city }: Concert): string {
  const prefix = `${city} — `
  return title.startsWith(prefix) ? title.slice(prefix.length) : title
}

function placeOf({ venue, city, country }: Concert): string {
  // « Singapore, Singapore », « Hong Kong, Hong Kong » : une fois suffit.
  return [venue, city, country === city ? null : country].filter(Boolean).join(', ')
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
  return (
    <ul className="divide-y">
      {concerts.map((concert) => (
        <li key={concert.id} className="flex items-center gap-3 py-2 pl-3">
          <span className="tabular w-[62px] shrink-0 text-xs leading-snug font-semibold">
            {dayRange(concert.start_at, concert.end_at)}
            <span className="text-faint block text-[11px] font-normal">
              {formatKst(concert.start_at, { weekday: 'short' })}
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
                <span className="text-muted-foreground block text-xs">{placeOf(concert)}</span>
              </>
            ) : (
              <>
                <span className="block truncate text-sm font-semibold">{concert.city}</span>
                <span className="text-muted-foreground block truncate text-xs">
                  {[concert.venue, concert.country === concert.city ? null : concert.country]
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
