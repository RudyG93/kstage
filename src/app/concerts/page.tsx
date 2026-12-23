import type { Metadata } from 'next'
import { ConcertsView } from '@/components/concerts/concerts-view'
import { countriesOf, getUpcomingConcerts } from '@/lib/events/concerts'

export const metadata: Metadata = {
  title: 'K-pop concerts and world tours',
  description:
    'Every upcoming k-pop concert in one list: world tours, venues and dates, by month and by country.',
  alternates: { canonical: '/concerts' },
}

export default async function ConcertsPage() {
  const concerts = await getUpcomingConcerts()
  return <ConcertsView concerts={concerts} countries={countriesOf(concerts)} country={null} />
}
