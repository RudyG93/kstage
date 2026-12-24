import { Suspense } from 'react'
import { ArrowRightIcon } from 'lucide-react'
import { AdminSection } from '@/components/admin/admin-section'
import { FeedbackList, FeedbackText } from '@/components/admin/feedback-list'
import { ReportsList } from '@/components/admin/reports-list'
import { ReviewList } from '@/components/admin/review-list'
import { StateDot } from '@/components/admin/state-dot'
import Link from '@/components/ui/link'
import { requireAdminPage } from '@/lib/auth/require-admin'
import { getOpenReports } from '@/lib/comments/moderation'
import {
  approveDebutCandidate,
  createLineupArtist,
  dismissDebutCandidate,
  ignoreLineupUnmatched,
} from '@/lib/debuts/actions'
import { getDebutQueue, getLineupQueue } from '@/lib/debuts/queue'
import { getFeedback } from '@/lib/feedback/queue'
import { getSourceHealth } from '@/lib/monitoring/queries'
import { ROBOTS, robotStatus } from '@/lib/monitoring/robots'

export const metadata = { title: 'À faire' }

/** Ce qui attend Rudy, et rien d'autre : une rubrique vide ne s'affiche pas. */
export default async function AdminTodoPage() {
  await requireAdminPage()
  const [feedback, answered, lineup, debuts, reports] = await Promise.all([
    getFeedback('new'),
    getFeedback('read'),
    getLineupQueue(),
    getDebutQueue(),
    getOpenReports(),
  ])
  const nothing = feedback.length + lineup.length + debuts.length + reports.length === 0

  return (
    <>
      <h1 className="font-heading mt-6 text-2xl font-bold tracking-tight">À faire</h1>
      <Suspense fallback={<div className="bg-card mt-4 h-12 rounded-xl border" />}>
        <RobotsLine />
      </Suspense>

      {nothing && <p className="mt-8 text-sm">Rien ne t’attend. Tout est trié.</p>}

      {feedback.length > 0 && (
        <AdminSection title="Avis des visiteurs" count={feedback.length}>
          <FeedbackList items={feedback} />
        </AdminSection>
      )}

      {reports.length > 0 && (
        <AdminSection title="Commentaires signalés" count={reports.length}>
          <ReportsList reports={reports} />
        </AdminSection>
      )}

      {lineup.length > 0 && (
        <AdminSection
          title="Vus dans les émissions, absents de KStage"
          count={lineup.length}
          hint="Ajouter crée la fiche complète depuis Fandom (10 à 25 secondes). Sans réponse, une ligne part après 30 jours sans repasser à l’antenne."
        >
          <ReviewList rows={lineup} onAdd={createLineupArtist} onDismiss={ignoreLineupUnmatched} />
        </AdminSection>
      )}

      {debuts.length > 0 && (
        <AdminSection
          title="Nouveaux groupes à valider"
          count={debuts.length}
          hint="Repérés sur Fandom, encore trop peu connus pour entrer tout seuls."
        >
          <ReviewList
            rows={debuts}
            onAdd={approveDebutCandidate}
            onDismiss={dismissDebutCandidate}
          />
        </AdminSection>
      )}

      {answered.length > 0 && (
        <details className="mt-8">
          <summary className="text-muted-foreground cursor-pointer text-sm font-medium">
            Avis déjà traités ({answered.length})
          </summary>
          <ul className="mt-3 space-y-3">
            {answered.map((item) => (
              <li key={item.id} className="rounded-xl border p-4">
                <FeedbackText item={item} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  )
}

async function RobotsLine() {
  const health = await getSourceHealth()
  const states = ROBOTS.map((robot) => robotStatus(robot, health ?? []).state)
  const down = states.filter((state) => state === 'down').length
  const watch = states.filter((state) => state === 'watch').length

  const text = !health
    ? 'État des robots illisible'
    : down > 0
      ? `${down} robot${down > 1 ? 's' : ''} en panne`
      : watch > 0
        ? `${watch} robot${watch > 1 ? 's' : ''} à surveiller`
        : 'Tous les robots tournent'
  return (
    <Link
      href="/admin/robots"
      className="bg-card hover:bg-hover mt-4 flex min-h-12 items-center gap-3 rounded-xl border px-4 text-sm font-medium transition-colors"
    >
      <StateDot state={down > 0 ? 'down' : watch > 0 || !health ? 'watch' : 'ok'} />
      {text}
      <ArrowRightIcon className="text-muted-foreground ml-auto size-4" aria-hidden />
    </Link>
  )
}
