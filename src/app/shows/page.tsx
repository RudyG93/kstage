import { Suspense } from 'react'
import type { Metadata, Route } from 'next'
import Link from '@/components/ui/link'
import Image from 'next/image'
import { Trophy } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { Expandable } from '@/components/ui/expandable'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { SHOW_DESCRIPTORS } from '@/lib/scrapers/music-shows/types'
import { formatKst, isFutureDate, isOlderThanDays } from '@/lib/events/date'
import { SITE_URL } from '@/lib/site'
import { shownFirst } from '@/lib/utils'
import { ShowWinsBlock } from '@/components/rails/recap-blocks'
import { NextEpisodes } from '@/components/show/next-episodes'
import { Skeleton } from '@/components/ui/skeleton'
import { useT } from '#i18n'
import { getT } from '@/lib/i18n/server'
import { INTL_LOCALES, type Locale } from '@/lib/i18n/config'
import { dateFormat } from '@/lib/i18n/formats'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return {
    title: t('Music shows'),
    description: t('Every music show episode covered by KStage — lineups, winners and stages.'),
    alternates: { canonical: '/shows' },
    openGraph: {
      title: t('Music shows — KStage'),
      description: t('Every music show episode covered by KStage.'),
      url: `${SITE_URL}/shows`,
    },
  }
}

/** Épisodes visibles par émission ; les plus anciens se déplient. */
const RECENT_COUNT = 5
/** Les hebdomadaires d'abord : The Show n'a plus de jour fixe. */
const SHOWS = SHOW_DESCRIPTORS.toSorted((a, b) => Number(b.weekly) - Number(a.weekly))

/** 0 = dimanche. Le 1er janvier 2023 en était un. */
const weekdayName = (weekday: number, locale: Locale) =>
  dateFormat(INTL_LOCALES[locale], { weekday: 'long', timeZone: 'UTC' }).format(
    Date.UTC(2023, 0, 1 + weekday),
  )

/**
 * Index des music shows — les 64 pages épisode n'avaient AUCUN point d'entrée :
 * on n'y arrivait que par le calendrier, à la bonne date, ou par un passage sur
 * une page groupe. Une seule page pour les 6 shows plutôt qu'un `/shows/[show]`
 * par diffuseur : à 64 épisodes au total, six pages seraient six pages minces.
 */
export default async function ShowsPage() {
  const t = await getT()
  const supabase = await createClient()
  // 64 lignes : la table entière tient largement, pas de pagination à prévoir
  // avant longtemps (6 shows × ~1 épisode/semaine).
  const [{ data }, { data: preemptions }] = await Promise.all([
    supabase
      .from('show_episodes')
      .select(
        'show_title, kst_day, episode_number, start_at, best_of, winner_name, winner_song, groups(name)',
      )
      .order('kst_day', { ascending: false }),
    supabase.from('show_preemptions').select('show_title, kst_day'),
  ])
  // Jour sans émission : un vainqueur a pu être désigné quand même (Music Bank
  // le fait), sinon la ligne n'a rien à montrer.
  const offAir = new Set((preemptions ?? []).map((p) => `${p.show_title}|${p.kst_day}`))

  const byShow = new Map<string, NonNullable<typeof data>>()
  for (const row of data ?? []) {
    // Les prochains sont en haut de la page, avec leur programme.
    if (isFutureDate(row.start_at)) continue
    if (!row.winner_name && offAir.has(`${row.show_title}|${row.kst_day}`)) continue
    const list = byShow.get(row.show_title)
    if (list) list.push(row)
    else byShow.set(row.show_title, [row])
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-6">
      <div className="space-y-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight">{t('Music shows')}</h1>
        <p className="text-muted-foreground text-sm">
          {t('Winners, lineups and stages from the six Korean music shows.')}
        </p>
      </div>

      <Suspense fallback={<Skeleton className="h-[320px] w-full rounded-lg" />}>
        <NextEpisodes />
      </Suspense>

      {/* Avant la liste des épisodes : le palmarès de la semaine. C'est la
          question qu'on se pose en arrivant ici, et elle n'avait de réponse
          nulle part — le vainqueur ne se lisait que page par page. */}
      <Suspense fallback={null}>
        <ShowWinsBlock variant="panel" />
      </Suspense>

      {SHOWS.map((show) => {
        const episodes = byShow.get(show.displayName) ?? []
        const shown = shownFirst(episodes.length, RECENT_COUNT)
        const older = episodes.slice(shown)
        return (
          <Panel key={show.id} id={show.id} className="scroll-mt-20">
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
                  ? `${t('{weekday}s', { weekday: weekdayName(show.slot.weekday, t.locale) })} · ${String(show.slot.hour).padStart(2, '0')}:${String(
                      show.slot.minute,
                    ).padStart(2, '0')} KST`
                  : t('Irregular schedule')}
                {episodes.length > 0 &&
                  ` · ${t.count(episodes.length, '{n} episode', '{n} episodes')}`}
              </p>
            </div>
            {episodes.length === 0 ? (
              <p className="text-muted-foreground p-3 text-sm">{t('No episode recorded yet.')}</p>
            ) : (
              <>
                <EpisodeList showId={show.id} episodes={episodes.slice(0, shown)} />
                {older.length > 0 && (
                  <Expandable name={show.id} more={t('Show {n} older', { n: older.length })}>
                    <EpisodeList showId={show.id} episodes={older} />
                  </Expandable>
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
  best_of: boolean
  winner_name: string | null
  winner_song: string | null
  groups: { name: string } | null
}

/** Le vainqueur arrive par Wikipedia, dans les jours qui suivent. */
const WINNER_KNOWN_AFTER_DAYS = 7

function EpisodeList({ showId, episodes }: { showId: string; episodes: readonly Episode[] }) {
  const t = useT()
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
              {!e.winner_name && (
                <span className="text-muted-foreground">
                  {e.best_of
                    ? t('Best of, past stages')
                    : isOlderThanDays(e.start_at, WINNER_KNOWN_AFTER_DAYS) &&
                      t('Special episode, no winner')}
                </span>
              )}
              {e.winner_name && (
                <>
                  <Trophy
                    className="text-amber mr-1.5 inline size-3.5 align-[-2px]"
                    aria-label={t('Winner')}
                  />
                  <span className="font-medium">{e.groups?.name ?? e.winner_name}</span>
                  {e.winner_song && (
                    <span className="text-muted-foreground"> · {e.winner_song}</span>
                  )}
                </>
              )}
            </span>
            <span className="tabular text-muted-foreground shrink-0 text-[11px]">
              {formatKst(e.start_at, t.locale, { month: 'short', day: 'numeric' })}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
