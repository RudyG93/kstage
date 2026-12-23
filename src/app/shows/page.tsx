import { Suspense } from 'react'
import type { Metadata, Route } from 'next'
import Link from '@/components/ui/link'
import Image from 'next/image'
import { Trophy } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { SHOW_DESCRIPTORS } from '@/lib/scrapers/music-shows/types'
import { formatKst } from '@/lib/events/date'
import { SITE_URL } from '@/lib/site'
import { ShowWinsBlock } from '@/components/rails/recap-blocks'

export const metadata: Metadata = {
  title: 'Music shows',
  description: 'Every music show episode covered by KStage — lineups, stages and discussion.',
  alternates: { canonical: '/shows' },
  openGraph: {
    title: 'Music shows — KStage',
    description: 'Every music show episode covered by KStage.',
    url: `${SITE_URL}/shows`,
  },
}

/** Épisodes visibles par émission ; les plus anciens se déplient. */
const RECENT_COUNT = 5
/** Les hebdomadaires d'abord : The Show n'a plus de jour fixe. */
const SHOWS = SHOW_DESCRIPTORS.toSorted((a, b) => Number(b.weekly) - Number(a.weekly))

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/**
 * Index des music shows — les 64 pages épisode n'avaient AUCUN point d'entrée :
 * on n'y arrivait que par le calendrier, à la bonne date, ou par un passage sur
 * une page groupe. Une seule page pour les 6 shows plutôt qu'un `/shows/[show]`
 * par diffuseur : à 64 épisodes au total, six pages seraient six pages minces.
 */
export default async function ShowsPage() {
  const supabase = await createClient()
  // 64 lignes : la table entière tient largement, pas de pagination à prévoir
  // avant longtemps (6 shows × ~1 épisode/semaine).
  const [{ data }, { data: preemptions }] = await Promise.all([
    supabase
      .from('show_episodes')
      .select(
        'show_title, kst_day, episode_number, start_at, winner_name, winner_song, groups(name)',
      )
      .order('kst_day', { ascending: false }),
    supabase.from('show_preemptions').select('show_title, kst_day'),
  ])
  // Jour sans émission : un vainqueur a pu être désigné quand même (Music Bank
  // le fait), sinon la ligne n'a rien à montrer.
  const offAir = new Set((preemptions ?? []).map((p) => `${p.show_title}|${p.kst_day}`))

  const byShow = new Map<string, NonNullable<typeof data>>()
  for (const row of data ?? []) {
    if (!row.winner_name && offAir.has(`${row.show_title}|${row.kst_day}`)) continue
    const list = byShow.get(row.show_title)
    if (list) list.push(row)
    else byShow.set(row.show_title, [row])
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-6">
      <div className="space-y-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight">Music shows</h1>
        <p className="text-muted-foreground text-sm">
          Winners, lineups and stages from the six Korean music shows.
        </p>
      </div>

      {/* Avant la liste des épisodes : le palmarès de la semaine. C'est la
          question qu'on se pose en arrivant ici, et elle n'avait de réponse
          nulle part — le vainqueur ne se lisait que page par page. */}
      <Suspense fallback={null}>
        <ShowWinsBlock variant="panel" />
      </Suspense>

      {SHOWS.map((show) => {
        const episodes = byShow.get(show.displayName) ?? []
        const older = episodes.slice(RECENT_COUNT)
        return (
          <Panel key={show.id}>
            <PanelHeader label={show.displayName} />
            <div className="flex items-center gap-3 border-b p-3">
              <Image
                src={show.iconUrl}
                alt=""
                width={40}
                height={40}
                unoptimized
                className="size-10 shrink-0 rounded-lg object-cover"
                aria-hidden
              />
              <p className="text-muted-foreground text-xs">
                {/* The Show ne diffuse plus toutes les semaines (4 épisodes en
                    2026) : annoncer un créneau hebdo serait faux. */}
                {show.weekly
                  ? `${WEEKDAYS[show.slot.weekday]}s · ${String(show.slot.hour).padStart(2, '0')}:${String(
                      show.slot.minute,
                    ).padStart(2, '0')} KST`
                  : 'Irregular schedule'}
                {episodes.length > 0 &&
                  ` · ${episodes.length} episode${episodes.length === 1 ? '' : 's'}`}
              </p>
            </div>
            {episodes.length === 0 ? (
              <p className="text-muted-foreground p-3 text-sm">No episode recorded yet.</p>
            ) : (
              <>
                <EpisodeList showId={show.id} episodes={episodes.slice(0, RECENT_COUNT)} />
                {older.length > 0 && (
                  <details className="group border-t">
                    <summary className="hover:bg-hover text-muted-foreground flex min-h-11 cursor-pointer items-center justify-center text-xs font-medium transition-colors group-open:hidden">
                      Show {older.length} older
                    </summary>
                    <EpisodeList showId={show.id} episodes={older} />
                  </details>
                )}
              </>
            )}
          </Panel>
        )
      })}
    </div>
  )
}

interface Episode {
  kst_day: string
  episode_number: number | null
  start_at: string
  winner_name: string | null
  winner_song: string | null
  groups: { name: string } | null
}

function EpisodeList({ showId, episodes }: { showId: string; episodes: readonly Episode[] }) {
  return (
    <ul className="divide-y">
      {episodes.map((e) => (
        <li key={e.kst_day}>
          <Link
            href={`/show/${showId}/${e.kst_day}` as Route}
            className="hover:bg-hover flex min-h-11 items-center gap-3 px-3 py-2 transition-colors"
          >
            <span className="tabular w-12 shrink-0 text-sm font-medium">
              {e.episode_number ? `#${e.episode_number}` : '—'}
            </span>
            {/* Le vainqueur d'abord : c'est ce qu'on vient chercher. Nom du
                roster s'il est connu, sinon celui de Wikipedia. */}
            <span className="min-w-0 flex-1 truncate text-sm">
              {e.winner_name && (
                <>
                  <Trophy
                    className="text-amber mr-1.5 inline size-3.5 align-[-2px]"
                    aria-label="Winner"
                  />
                  <span className="font-medium">{e.groups?.name ?? e.winner_name}</span>
                  {e.winner_song && (
                    <span className="text-muted-foreground"> · {e.winner_song}</span>
                  )}
                </>
              )}
            </span>
            <span className="tabular text-muted-foreground shrink-0 text-[11px]">
              {formatKst(e.start_at, { month: 'short', day: 'numeric' })}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
