import type { Metadata } from 'next'
import { ConcertsView } from '@/components/concerts/concerts-view'
import { countriesOf, getUpcomingConcerts } from '@/lib/events/concerts'
import { getFollowedGroupIds } from '@/lib/follows/queries'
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
  const [concerts, followedIds] = await Promise.all([getUpcomingConcerts(), getFollowedGroupIds()])
  return (
    <ConcertsView
      concerts={concerts}
      countries={countriesOf(concerts)}
      country={null}
      followedIds={followedIds}
    />
  )
}
