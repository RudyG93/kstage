import type { Route } from 'next'
import { redirect } from 'next/navigation'
import { currentMonth, monthSlug } from '@/lib/events/comeback-months'

// Sans ça, la redirection serait figée au mois du dernier déploiement.
export const dynamic = 'force-dynamic'

/** `/comebacks` : l'adresse courte, toujours le mois en cours. */
export default function ComebacksPage() {
  redirect(`/comebacks/${monthSlug(currentMonth(new Date()))}` as Route)
}
