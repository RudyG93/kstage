import type { Route } from 'next'
import Link from '@/components/ui/link'
import { ConcertRows } from '@/components/concerts/concert-rows'
import { CountrySelect } from '@/components/concerts/country-select'
import { EmptyState } from '@/components/ui/empty-state'
import { Panel } from '@/components/ui/panel'
import type { Concert, Country } from '@/lib/events/concerts'
import { formatKst } from '@/lib/events/date'

/** Corps commun de `/concerts` et `/concerts/[country]`. */
export function ConcertsView({
  concerts,
  countries,
  country,
}: {
  concerts: readonly Concert[]
  countries: readonly Country[]
  country: Country | null
}) {
  const byMonth = Map.groupBy(concerts, (c) =>
    formatKst(c.start_at, { month: 'long', year: 'numeric' }),
  )
  const artists = new Set(concerts.map((c) => c.groups.name)).size

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-6">
      <header className="space-y-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-balance">
          {country ? `K-pop concerts in ${country.name}` : 'K-pop concerts'}
        </h1>
        <p className="text-muted-foreground text-sm">
          {concerts.length === 0
            ? 'No dates announced yet.'
            : `${concerts.length} upcoming date${concerts.length === 1 ? '' : 's'} from ${artists} artist${artists === 1 ? '' : 's'}, checked daily. Confirm with the organiser before you book.`}
        </p>
      </header>

      {countries.length > 0 && (
        <CountrySelect countries={countries} current={country?.slug ?? null} />
      )}

      {concerts.length === 0 && (
        <EmptyState
          title="No concerts right now"
          description="New tour dates land here as soon as they are announced."
          action={{ label: 'Open calendar', href: '/calendar' }}
        />
      )}

      {[...byMonth].map(([month, rows]) => (
        <section key={month} className="space-y-2">
          <h2 className="flex items-baseline justify-between text-base font-bold">
            {month}
            <span className="tabular text-muted-foreground text-xs font-normal">
              {rows.length} date{rows.length === 1 ? '' : 's'}
            </span>
          </h2>
          <Panel>
            <ConcertRows concerts={rows} />
          </Panel>
        </section>
      ))}

      {/* Vrais liens : la liste déroulante ne se suit pas sans JavaScript, ni
          par un moteur de recherche. */}
      {countries.length > 1 && (
        <nav aria-label="Concerts by country" className="space-y-2 border-t pt-5">
          <h2 className="text-sm font-bold">By country</h2>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {countries.map((c) => (
              <li key={c.slug}>
                <Link
                  href={`/concerts/${c.slug}` as Route}
                  aria-current={c.slug === country?.slug ? 'page' : undefined}
                  className="text-muted-foreground hover:text-foreground aria-[current]:text-foreground inline-flex min-h-8 items-center text-sm transition-colors aria-[current]:font-medium"
                >
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <p className="text-faint text-xs">
        Dates from the{' '}
        <a
          href="https://kpop.fandom.com"
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="underline underline-offset-4"
        >
          Kpop Wiki
        </a>{' '}
        community, under{' '}
        <a
          href="https://creativecommons.org/licenses/by-sa/3.0/"
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="underline underline-offset-4"
        >
          CC BY-SA
        </a>
        .
      </p>
    </div>
  )
}
