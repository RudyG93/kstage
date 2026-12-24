import type { Route } from 'next'
import { FeedbackDialog } from '@/components/feedback/feedback-dialog'
import Link from '@/components/ui/link'
import { ConcertRows } from '@/components/concerts/concert-rows'
import { CountrySelect } from '@/components/concerts/country-select'
import { EmptyState } from '@/components/ui/empty-state'
import { Panel } from '@/components/ui/panel'
import type { Concert, Country } from '@/lib/events/concerts'
import { formatKst } from '@/lib/events/date'
import { useT } from '#i18n'
import { countryName } from '@/lib/i18n/country'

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
  const t = useT()
  const byMonth = Map.groupBy(concerts, (c) =>
    formatKst(c.start_at, t.locale, { month: 'long', year: 'numeric' }),
  )
  const artists = new Set(concerts.map((c) => c.groups.name)).size

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-6">
      <header className="space-y-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-balance">
          {country
            ? t('K-pop concerts in {country}', { country: countryName(country.name, t.locale) })
            : t('K-pop concerts')}
        </h1>
        <p className="text-muted-foreground text-sm">
          {concerts.length === 0
            ? t('No dates announced yet.')
            : t(
                '{dates} from {artists}, checked daily. Confirm with the organiser before you book.',
                {
                  dates: t.count(concerts.length, '{n} upcoming date', '{n} upcoming dates'),
                  artists: t.count(artists, '{n} artist', '{n} artists'),
                },
              )}
        </p>
      </header>

      {countries.length > 0 && (
        <CountrySelect
          countries={countries.map((c) => ({ ...c, name: countryName(c.name, t.locale) }))}
          current={country?.slug ?? null}
        />
      )}

      {concerts.length === 0 && (
        <EmptyState
          title={t('No concerts right now')}
          description={t('New tour dates land here as soon as they are announced.')}
          action={{ label: t('Open calendar'), href: '/calendar' }}
        />
      )}

      {[...byMonth].map(([month, rows]) => (
        <section key={month} className="space-y-2">
          <h2 className="flex items-baseline justify-between text-base font-bold">
            {month}
            <span className="tabular text-muted-foreground text-xs font-normal">
              {t.count(rows.length, '{n} date', '{n} dates')}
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
        <nav aria-label={t('Concerts by country')} className="space-y-2 border-t pt-5">
          <h2 className="text-sm font-bold">{t('By country')}</h2>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {countries.map((c) => (
              <li key={c.slug}>
                <Link
                  href={`/concerts/${c.slug}` as Route}
                  aria-current={c.slug === country?.slug ? 'page' : undefined}
                  className="text-muted-foreground hover:text-foreground aria-[current]:text-foreground inline-flex min-h-8 items-center text-sm transition-colors aria-[current]:font-medium"
                >
                  {countryName(c.name, t.locale)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <p className="text-faint text-xs">
        {t.rich('Dates from the {source} community, under {licence}.', {
          source: <SourceAnchor href="https://kpop.fandom.com">Kpop Wiki</SourceAnchor>,
          licence: (
            <SourceAnchor href="https://creativecommons.org/licenses/by-sa/3.0/">
              CC BY-SA
            </SourceAnchor>
          ),
        })}
      </p>
      <FeedbackDialog report className="text-xs" />
    </div>
  )
}

function SourceAnchor({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="underline underline-offset-4"
    >
      {children}
    </a>
  )
}
