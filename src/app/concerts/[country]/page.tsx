import { cache } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ConcertsView } from '@/components/concerts/concerts-view'
import { countriesOf, countrySlug, getUpcomingConcerts } from '@/lib/events/concerts'
import { getFollowedGroupIds } from '@/lib/follows/queries'
import { getT } from '@/lib/i18n/server'
import { countryName } from '@/lib/i18n/country'

// Partagé entre generateMetadata et la page : une seule lecture.
const load = cache(async (slug: string) => {
  const all = await getUpcomingConcerts()
  const countries = countriesOf(all)
  return {
    countries,
    country: countries.find((c) => c.slug === slug) ?? null,
    concerts: all.filter((c) => c.country && countrySlug(c.country) === slug),
  }
})

export async function generateMetadata({
  params,
}: {
  params: Promise<{ country: string }>
}): Promise<Metadata> {
  const t = await getT()
  const { country, concerts } = await load((await params).country)
  if (!country) return {}
  const artists = [...new Set(concerts.map((c) => c.groups.name))].slice(0, 3).join(', ')
  return {
    title: t('K-pop concerts in {country}', { country: countryName(country.name, t.locale) }),
    description: t(
      'Upcoming k-pop concerts in {country}: dates and venues for {artists} and more.',
      {
        country: countryName(country.name, t.locale),
        artists,
      },
    ),
    alternates: { canonical: `/concerts/${country.slug}` },
  }
}

export default async function CountryConcertsPage({
  params,
}: {
  params: Promise<{ country: string }>
}) {
  const [{ country, countries, concerts }, followedIds] = await Promise.all([
    params.then((p) => load(p.country)),
    getFollowedGroupIds(),
  ])
  // Plus de date dans ce pays (ou pays inconnu) : pas de page vide à indexer.
  if (!country) notFound()
  return (
    <ConcertsView
      concerts={concerts}
      countries={countries}
      country={country}
      followedIds={followedIds}
    />
  )
}
