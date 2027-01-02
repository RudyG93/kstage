import type { Route } from 'next'
import { MapPin } from 'lucide-react'
import { FeedbackDialog } from '@/components/feedback/feedback-dialog'
import Link from '@/components/ui/link'
import { ConcertMonths } from '@/components/concerts/concert-months'
import { CountrySelect } from '@/components/concerts/country-select'
import { DateCredit } from '@/components/events/date-credit'
import { EmptyState } from '@/components/ui/empty-state'
import { Unbroken } from '@/components/ui/unbroken'
import { toConcertMonths } from '@/lib/events/concert-rows'
import type { Concert, Country } from '@/lib/events/concerts'
import { groupHref } from '@/lib/events/href'
import { useT } from '#i18n'
import { countryName } from '@/lib/i18n/country'

/** Corps commun de `/concerts` et `/concerts/[country]`. */
export function ConcertsView({
  concerts,
  countries,
  country,
  here,
  followed,
}: {
  concerts: readonly Concert[]
  countries: readonly Country[]
  country: Country | null
  /** Le pays du visiteur, s'il y a des concerts : c'est souvent lui qu'on cherche. */
  here?: Country
  /** Ce que suit le visiteur, solistes de ses groupes compris. */
  followed: ReadonlySet<string>
}) {
  const t = useT()
  const mine = new Set(
    concerts
      .flatMap(({ acts }) => acts)
      .filter(({ group_id }) => followed.has(group_id))
      .map((act) => `${groupHref(act)}#tour-dates`),
  )
  const artists = new Set(concerts.flatMap(({ acts }) => acts.map(({ name }) => name))).size

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-6">
      <header className="space-y-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-balance">
          <Unbroken
            text={
              country
                ? t('K-pop concerts in {country}', { country: countryName(country.name, t.locale) })
                : t('K-pop concerts')
            }
          />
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
        <div className="flex flex-wrap items-center gap-2">
          <CountrySelect
            countries={countries.map((c) => ({ ...c, name: countryName(c.name, t.locale) }))}
            current={country?.slug ?? null}
          />
          {here && (
            <Link
              href={`/concerts/${here.slug}` as Route}
              className="bg-secondary hover:bg-hover inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-medium transition-colors"
            >
              <MapPin className="text-rose size-4" aria-hidden />
              {countryName(here.name, t.locale)} · {t.count(here.count, '{n} date', '{n} dates')}
            </Link>
          )}
        </div>
      )}

      {concerts.length === 0 && (
        <EmptyState
          title={t('No concerts right now')}
          description={t('New tour dates land here as soon as they are announced.')}
          action={{ label: t('Open calendar'), href: '/calendar' }}
        />
      )}

      <ConcertMonths months={toConcertMonths(concerts, t.locale)} mine={[...mine]} />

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

      <DateCredit of="concerts" />
      <FeedbackDialog report className="text-xs" />
    </div>
  )
}
