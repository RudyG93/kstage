import { Suspense } from 'react'
import { ArrowRightIcon } from 'lucide-react'
import { AdminSection } from '@/components/admin/admin-section'
import { FeedbackList, FeedbackText } from '@/components/admin/feedback-list'
import { PhotoList } from '@/components/admin/photo-list'
import { ReportsList } from '@/components/admin/reports-list'
import { RestoreList } from '@/components/admin/restore-list'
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
  restoreDebutCandidate,
  restoreLineupArtist,
} from '@/lib/debuts/actions'
import {
  getDebutQueue,
  getIgnoredLineup,
  getLineupQueue,
  getUnpicturedGroups,
} from '@/lib/debuts/queue'
import { getFeedback } from '@/lib/feedback/queue'
import { setGroupImage, uploadGroupImage } from '@/lib/groups/banner-actions'
import { getSourceHealth } from '@/lib/monitoring/queries'
import { ROBOTS, robotStatus } from '@/lib/monitoring/robots'

export const metadata = { title: 'À faire' }

/** Ce qui attend Rudy, et rien d'autre : une rubrique vide ne s'affiche pas. */
export default async function AdminTodoPage() {
  await requireAdminPage()
  const [feedback, answered, unpictured, lineup, ignored, debuts, reports] = await Promise.all([
    getFeedback('new'),
    getFeedback('read'),
    getUnpicturedGroups(),
    getLineupQueue(),
    getIgnoredLineup(),
    getDebutQueue(),
    getOpenReports(),
  ])
  const waiting = [feedback, unpictured, lineup.first, debuts.first, reports]
  const nothing = waiting.every((list) => list.length === 0)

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

      {unpictured.length > 0 && (
        <AdminSection
          title="Ajoutés, mais invisibles"
          count={unpictured.length}
          hint="Il leur manque une image. Envoie la tienne, ou colle l’adresse d’une image."
        >
          <PhotoList
            items={unpictured.map((group) => ({ ...group, detail: 'Sans image', photo: null }))}
            onSave={setGroupImage}
            onUpload={uploadGroupImage}
          />
        </AdminSection>
      )}

      {lineup.first.length > 0 && (
        <AdminSection
          title="Vus dans les émissions, absents de KStage"
          count={lineup.first.length}
          hint="Ajouter crée la fiche complète depuis Fandom (10 à 25 secondes). Un artiste écarté ne revient pas tout seul."
        >
          <ReviewList
            rows={lineup.first}
            onAdd={createLineupArtist}
            onDismiss={ignoreLineupUnmatched}
            onRestore={restoreLineupArtist}
          />
        </AdminSection>
      )}

      {debuts.first.length > 0 && (
        <AdminSection
          title="Nouveaux artistes à valider"
          count={debuts.first.length}
          hint="Repérés sur Fandom. Ils sont suivis, leur audience monte, ou ils débutent ces jours-ci."
        >
          <ReviewList
            rows={debuts.first}
            onAdd={approveDebutCandidate}
            onDismiss={dismissDebutCandidate}
            onRestore={restoreDebutCandidate}
          />
        </AdminSection>
      )}

      {lineup.later.length + debuts.later.length > 0 && (
        <details className="mt-8">
          <summary className="text-muted-foreground cursor-pointer text-sm font-medium">
            Encore peu suivis ({lineup.later.length + debuts.later.length})
          </summary>
          <p className="text-muted-foreground mt-2 text-sm">
            Rien à faire : le robot relit leur audience, et les remonte dès qu’ils comptent.
          </p>
          {lineup.later.length > 0 && (
            <AdminSection title="Vus dans les émissions">
              <ReviewList
                rows={lineup.later}
                onAdd={createLineupArtist}
                onDismiss={ignoreLineupUnmatched}
                onRestore={restoreLineupArtist}
              />
            </AdminSection>
          )}
          {debuts.later.length > 0 && (
            <AdminSection title="Repérés sur Fandom">
              <ReviewList
                rows={debuts.later}
                onAdd={approveDebutCandidate}
                onDismiss={dismissDebutCandidate}
                onRestore={restoreDebutCandidate}
              />
            </AdminSection>
          )}
        </details>
      )}

      {ignored.length > 0 && (
        <details className="mt-8">
          <summary className="text-muted-foreground cursor-pointer text-sm font-medium">
            Écartés, mais vus dans une émission ce mois-ci ({ignored.length})
          </summary>
          <div className="mt-3">
            <RestoreList rows={ignored} onRestore={restoreLineupArtist} />
          </div>
        </details>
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
