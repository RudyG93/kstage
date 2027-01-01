import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { ConcertsView } from '@/components/concerts/concerts-view'
import { countriesOf, getUpcomingConcerts } from '@/lib/events/concerts'
import { getFollowedReach } from '@/lib/follows/soloists'
import { countryCode } from '@/lib/i18n/country'
import { getT } from '@/lib/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return {
    title: t('K-pop concerts and world tours'),
    description: t(
      'Every upcoming k-pop concert in one list: world tours, venues and dates, by month and by country.',
    ),
    alternates: { canonical: '/concerts' },
  }
}

export default async function ConcertsPage() {
  const [concerts, followed, visitor] = await Promise.all([
    getUpcomingConcerts(),
    getFollowedReach(),
    headers(),
  ])
  const countries = countriesOf(concerts)
  const here = visitor.get('x-vercel-ip-country')
  return (
    <ConcertsView
      concerts={concerts}
      countries={countries}
      country={null}
      here={countries.find(({ name }) => here !== null && countryCode(name) === here)}
      followed={followed}
    />
  )
}
