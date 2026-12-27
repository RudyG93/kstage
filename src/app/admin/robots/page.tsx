import { Suspense } from 'react'
import { AdminSection } from '@/components/admin/admin-section'
import { ProblemList } from '@/components/admin/problem-list'
import { RunRobot } from '@/components/admin/run-robot'
import { StateDot } from '@/components/admin/state-dot'
import { adminT } from '@/lib/admin/format'
import { requireAdminPage } from '@/lib/auth/require-admin'
import { relativeTime } from '@/lib/events/date'
import { runDataHealthChecks } from '@/lib/health/checks'
import { cooldownLeft } from '@/lib/health/cooldown'
import { CRON_LOG_SOURCE, REMEDIES, TRIGGERABLE_CRONS, type Remedy } from '@/lib/health/remedies'
import { summarizeRun } from '@/lib/health/run-summary'
import { getRecentRuns, type Run } from '@/lib/monitoring/queries'
import { evaluateSourceHealth, MONITORED_SOURCES } from '@/lib/monitoring/health'
import { ROBOTS, robotStatus, type Robot, type RobotState } from '@/lib/monitoring/robots'
import { createServiceClient } from '@/lib/supabase/service'

export const metadata = { title: 'Robots' }

const STATE_TEXT: Record<RobotState, string> = {
  ok: 'Tourne',
  watch: 'À surveiller',
  down: 'En panne',
  never: 'Pas encore passé',
}

const SOURCE_LABELS = new Map(MONITORED_SOURCES.map((spec) => [spec.source, spec.label]))

export default async function AdminRobotsPage() {
  await requireAdminPage()
  const runs = await getRecentRuns()

  return (
    <>
      <h1 className="font-heading mt-6 text-2xl font-bold tracking-tight">Robots</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        Ils remplissent le site tout seuls. Lance-en un seulement si tu ne veux pas attendre son
        prochain passage.
      </p>
      {runs ? (
        <Robots runs={runs} />
      ) : (
        <p className="text-destructive mt-4 text-sm">Le journal des robots est illisible.</p>
      )}
      <Suspense
        fallback={
          <p className="text-muted-foreground mt-8 text-sm">Vérification des données du site…</p>
        }
      >
        <Problems runs={runs ?? []} />
      </Suspense>
    </>
  )
}

function Robots({ runs }: { runs: readonly Run[] }) {
  const { checks } = evaluateSourceHealth(runs, new Date())
  return (
    <ul className="bg-card mt-4 divide-y overflow-hidden rounded-xl border">
      {ROBOTS.map((robot) => {
        const { state, lastRunAt, alerts } = robotStatus(robot, checks)
        const latest = robot.sources.flatMap(
          (source) => runs.find((run) => run.source === source) ?? [],
        )
        return (
          <li key={robot.name} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3">
            <StateDot state={state} />
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold">{robot.name}</h2>
              <p className="text-muted-foreground text-xs">
                {STATE_TEXT[state]}
                {lastRunAt && `, passé ${relativeTime(lastRunAt, adminT)}`}
              </p>
            </div>
            {robot.cron && <RunRobot cron={robot.cron} waitMinutes={waitFor(robot.cron, runs)} />}
            <div className="text-muted-foreground basis-full pl-5.5 text-xs">
              {alerts.map((alert) => (
                <p key={alert} className="text-amber-700 dark:text-amber-400">
                  {alert}
                </p>
              ))}
              <p>
                {robot.does} {robot.every[0].toUpperCase() + robot.every.slice(1)}.
              </p>
              <Reports robot={robot} runs={latest} />
              {robot.file && latest.length > 0 && (
                <a
                  href={robot.file}
                  className="text-primary mt-1 inline-block font-semibold hover:underline"
                >
                  Télécharger la dernière
                </a>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/** Le dernier compte rendu de chaque source : une phrase, et le brut replié. */
function Reports({ robot, runs }: { robot: Robot; runs: readonly Run[] }) {
  return (
    <ul className="mt-1 space-y-0.5">
      {runs.map((run) => (
        <li key={run.id}>
          <details>
            <summary className="hover:text-foreground cursor-pointer break-words">
              {robot.sources.length > 1 && `${SOURCE_LABELS.get(run.source) ?? run.source} : `}
              {summarizeRun(run.source, run.status, run.details, run.error_msg)}
            </summary>
            <pre className="bg-secondary mt-1 max-h-64 overflow-auto rounded-lg p-2 text-[11px] break-all whitespace-pre-wrap">
              {JSON.stringify(run.details, null, 2)}
            </pre>
          </details>
        </li>
      ))}
    </ul>
  )
}

type Cron = (typeof TRIGGERABLE_CRONS)[number]
const waitFor = (cron: Cron, runs: readonly Run[]) =>
  cooldownLeft(cron, runs.find((run) => run.source === CRON_LOG_SOURCE[cron])?.started_at)

const GROUPS: readonly { kind: Remedy['kind']; title: string; hint: string }[] = [
  {
    kind: 'one_click',
    title: 'Un robot peut le réparer',
    hint: 'Ils y passent déjà chaque jour. Le bouton accélère.',
  },
  { kind: 'here', title: 'À corriger à la main', hint: 'Depuis cette administration.' },
  { kind: 'auto', title: 'Rien à faire', hint: 'Ça se complète avec le temps.' },
  {
    kind: 'code',
    title: 'Pour une séance de code',
    hint: 'Il faut toucher à la base ou au code. Les notes sont techniques, exprès.',
  },
]

/** Déjà visibles ailleurs : la file d'artistes dans À faire, les échecs ci-dessus. */
const SHOWN_ELSEWHERE = new Set(['lineup_unmatched_pending', 'scrape_errors_recent'])

async function Problems({ runs }: { runs: readonly Run[] }) {
  // Service role : certains contrôles lisent des tables fermées au public.
  const report = await runDataHealthChecks(createServiceClient()).catch((e: unknown) => {
    console.error(`[admin] contrôles : ${String(e)}`)
    return null
  })
  if (!report) {
    return (
      <p className="text-destructive mt-8 text-sm">
        Les données du site n’ont pas pu être vérifiées. Recharge la page dans un instant.
      </p>
    )
  }
  const open = report.checks.filter((check) => check.count > 0 && !SHOWN_ELSEWHERE.has(check.id))

  return (
    <>
      <h2 className="font-heading mt-10 text-xl font-bold tracking-tight">Données à compléter</h2>
      <p className="text-muted-foreground mt-1 text-sm">
        {report.checks.length - open.length} contrôles sur {report.checks.length} sans rien à
        signaler.
      </p>
      {GROUPS.map(({ kind, title, hint }) => {
        const problems = open.flatMap((check) => {
          const remedy = REMEDIES[check.id]
          if (remedy?.kind !== kind) return []
          const waitMinutes = remedy.kind === 'one_click' ? waitFor(remedy.cron, runs) : 0
          return [{ ...check, remedy, waitMinutes }]
        })
        if (problems.length === 0) return null
        return (
          <AdminSection key={kind} title={title} hint={hint}>
            <ProblemList problems={problems} />
          </AdminSection>
        )
      })}
    </>
  )
}
