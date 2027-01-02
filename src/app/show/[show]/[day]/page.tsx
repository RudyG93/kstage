import { cache, Suspense } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FeedbackDialog } from '@/components/feedback/feedback-dialog'
import Link from '@/components/ui/link'
import type { Route } from 'next'
import Image from 'next/image'
import { ExternalLink } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getViewer } from '@/lib/supabase/viewer'
import { getCommentsForTarget } from '@/lib/comments/queries'
import { COMMUNITY_OPEN } from '@/lib/features'
import { buildCommentThreads, sortThreads } from '@/lib/comments/tree'
import { dateAndTime, dayMonthYear, isFutureDate, kstDayBounds } from '@/lib/events/date'
import { extractYouTubeId } from '@/lib/events/youtube-id'
import { SHOW_DESCRIPTORS } from '@/lib/scrapers/music-shows/types'
import { faceCrop } from '@/lib/images/cloudinary'
import { Breadcrumbs } from '@/components/seo/breadcrumbs'
import { WinnerBanner } from '@/components/show/winner-banner'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { Skeleton } from '@/components/ui/skeleton'
import { CommentSection } from '@/components/mv/comments/comment-section'
import { groupHref } from '@/lib/events/href'
import { INTL_LOCALES } from '@/lib/i18n/config'
import { dateFormat } from '@/lib/i18n/formats'
import { getT } from '@/lib/i18n/server'
import { getViewerTimeZone } from '@/lib/profiles/timezone'
import { STAGE_VIDEO, stagesIn } from '@/lib/events/stage-video'
import { visitorCountry } from '@/lib/visitor-country'

// Page ÉPISODE de music show (demande Rudy 2026-07-17) : logo du show,
// numéro/date, lineup complet, stages YouTube des participants, commentaires.
// Ancrée sur show_episodes (une row par show + jour KST, upsertée par le cron) —
// les rows events du jour restent la source du lineup/stages à l'affichage.

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

async function loadEpisode(show: string, day: string) {
  const descriptor = SHOW_DESCRIPTORS.find((s) => s.id === show)
  if (!descriptor || !DAY_RE.test(day)) return null
  const supabase = await createClient()
  const { data: episode } = await supabase
    .from('show_episodes')
    .select(
      'id, show_title, kst_day, episode_number, start_at, best_of, winner_name, winner_song, winner_nth, winner_group_id',
    )
    .eq('show_title', descriptor.displayName)
    .eq('kst_day', day)
    .maybeSingle()
  if (!episode) return null
  return { descriptor, episode }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ show: string; day: string }>
}): Promise<Metadata> {
  const t = await getT()
  const { show, day } = await params
  const loaded = await loadEpisode(show, day)
  if (!loaded) return { title: t('Episode not found') }
  const { episode } = loaded
  const label = episode.episode_number
    ? `${episode.show_title} #${episode.episode_number}`
    : episode.show_title
  return {
    title: `${label} · ${dayMonthYear(episode.start_at, t.locale)}`,
    description: t('{episode} — lineup, winner and stages on KStage.', { episode: label }),
  }
}

/**
 * Épisodes voisins du même show — la page était un cul-de-sac : on y arrivait
 * par le calendrier, à la bonne date, et on n'en sortait que par « retour ».
 * Deux requêtes bornées à 1 ligne sur `show_episodes` (64 lignes en base).
 */
const getNeighbourEpisodes = cache(async (showTitle: string, day: string) => {
  const supabase = await createClient()
  const [prev, next] = await Promise.all([
    supabase
      .from('show_episodes')
      .select('kst_day, episode_number')
      .eq('show_title', showTitle)
      .lt('kst_day', day)
      .order('kst_day', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('show_episodes')
      .select('kst_day, episode_number')
      .eq('show_title', showTitle)
      .gt('kst_day', day)
      .order('kst_day', { ascending: true })
      .limit(1)
      .maybeSingle(),
  ])
  return { prev: prev.data, next: next.data }
})

type Loaded = NonNullable<Awaited<ReturnType<typeof loadEpisode>>>
type Episode = Loaded['episode']

// Lineup du jour, partagé header/corps — cache() dédoublonne (même référence
// `episode` passée aux deux composants streamés).
const getEpisodeLineup = cache(async (episode: Episode) => {
  const supabase = await createClient()
  const { from, to } = kstDayBounds(episode.start_at)
  const { data: rows } = await supabase
    .from('events')
    .select(
      `id, title, start_at, lineup_state, ${STAGE_VIDEO}, groups!inner(slug, artist_slug, name, image_url)`,
    )
    .eq('type', 'music_show')
    .eq('title', episode.show_title)
    .eq('hidden', false)
    .gte('start_at', from)
    .lt('start_at', to)
    .order('start_at', { ascending: true })
  // Ceux qui sont passés d'abord, les absents à la fin.
  return stagesIn(rows ?? [], await visitorCountry()).toSorted(
    (a, b) => Number(a.lineup_state === 'unconfirmed') - Number(b.lineup_state === 'unconfirmed'),
  )
})

/** Bandeau vainqueur — streamé : une requête pour l'image du groupe, qui n'a
 * pas à retarder le header. */
async function Winner({ episode }: { episode: Episode }) {
  if (!episode.winner_name) return null
  let slug: string | null = null
  let artistSlug: string | null = null
  let image: string | null = null
  let name = episode.winner_name
  if (episode.winner_group_id) {
    const supabase = await createClient()
    const { data } = await supabase
      .from('groups')
      .select('slug, artist_slug, name, image_url')
      .eq('id', episode.winner_group_id)
      .maybeSingle()
    slug = data?.slug ?? null
    artistSlug = data?.artist_slug ?? null
    image = data?.image_url ?? null
    // Wikipedia écrit « Ateez » et « Zerobaseone » là où l'app dit « ATEEZ » et
    // « ZEROBASEONE ». Le groupe est déjà résolu ici : autant le NOMMER comme
    // partout ailleurs. Le nom scrapé ne survit que hors roster.
    name = data?.name ?? name
  }
  return (
    <WinnerBanner
      name={name}
      song={episode.winner_song}
      nth={episode.winner_nth}
      groupSlug={slug}
      groupArtistSlug={artistSlug}
      groupImage={image}
    />
  )
}

/** Prev / next épisode — streamé : deux requêtes qui n'ont pas à retarder le
 * premier octet. Libellé = le numéro quand il existe (5 épisodes sur 64 n'en
 * ont pas), la date sinon. */
async function EpisodeNav({ showId, episode }: { showId: string; episode: Episode }) {
  const t = await getT()
  const { prev, next } = await getNeighbourEpisodes(episode.show_title, episode.kst_day)
  const label = (e: { kst_day: string; episode_number: number | null }) =>
    e.episode_number ? `#${e.episode_number}` : e.kst_day
  const cls =
    'label-data-inline text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-sm px-2 py-1 text-xs font-semibold transition-colors outline-none focus-visible:ring-2'
  return (
    <nav aria-label={t('Episode navigation')} className="flex items-center justify-between gap-2">
      {prev ? (
        <Link href={`/show/${showId}/${prev.kst_day}` as Route} className={cls}>
          ← {label(prev)}
        </Link>
      ) : (
        <span />
      )}
      <Link href="/shows" className={cls}>
        {t('All episodes')}
      </Link>
      {next ? (
        <Link href={`/show/${showId}/${next.kst_day}` as Route} className={cls}>
          {label(next)} →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  )
}

/** Lineup + commentaires — streamés après le header (route 3/5). Le
 * statut HTTP est déjà décidé (loadEpisode + notFound dans la page). */
async function EpisodeBody({ episode, path }: { episode: Episode; path: string }) {
  const t = await getT()
  const { user } = await getViewer()
  const viewerId = user?.id ?? null

  const [lineup, flatComments] = await Promise.all([
    getEpisodeLineup(episode),
    getCommentsForTarget({ episodeId: episode.id }, viewerId),
  ])
  const commentThreads = sortThreads(buildCommentThreads(flatComments), 'top')
  const nonDiffuses = lineup.filter((e) => e.lineup_state === 'unconfirmed').length

  return (
    <>
      <Panel>
        {/* Le compteur ne mélange plus deux réalités opposées : « Stages — 22 »
            comptait 13 passages réels ET 9 groupes annoncés qui ne sont jamais
            venus (M Countdown du 13/08). On compte les passages tenus, et on
            mentionne les autres à part. */}
        <PanelHeader
          label={
            nonDiffuses > 0
              ? t('Stages ({n}), {missing} announced without a new stage', {
                  n: lineup.length - nonDiffuses,
                  missing: nonDiffuses,
                })
              : t('Stages ({n})', { n: lineup.length })
          }
        />
        {lineup.length === 0 ? (
          <p className="text-muted-foreground px-3 py-4 text-sm">
            {episode.best_of
              ? t('Best-of episode: past stages, nobody performed live.')
              : isFutureDate(episode.start_at)
                ? t('The line-up usually comes out the day before.')
                : t('We don’t have the line-up of this episode.')}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-px sm:grid-cols-2">
            {lineup.map((e) => {
              const videoId = e.stage_url ? extractYouTubeId(e.stage_url) : null
              const nonDiffuse = e.lineup_state === 'unconfirmed'
              return (
                <div
                  key={e.id}
                  // L'état est porté par le LIBELLÉ, jamais par l'opacité seule :
                  // atténuer la tuile entière faisait passer `text-muted-foreground`
                  // sous le seuil de contraste WCAG (attrapé par la spec a11y sur
                  // /show/inkigayo/2026-08-16, qui compte 7 non-confirmés). Seule
                  // la vignette — décorative, `aria-hidden` — est atténuée.
                  className="flex items-center gap-3 p-3"
                >
                  {e.groups?.image_url ? (
                    <Image
                      src={faceCrop(e.groups.image_url, 72, 72)}
                      alt=""
                      width={36}
                      height={36}
                      unoptimized
                      className={`size-9 shrink-0 rounded-md object-cover ${nonDiffuse ? 'opacity-50' : ''}`}
                      aria-hidden
                    />
                  ) : (
                    <span
                      className="bg-hover text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-md text-sm font-bold"
                      aria-hidden
                    >
                      {e.groups?.name?.[0] ?? '?'}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <Link
                      href={groupHref(e.groups) as Route}
                      className="hover:text-primary block truncate text-sm font-semibold transition-colors"
                    >
                      {e.groups.name}
                    </Link>
                    {videoId ? (
                      <a
                        href={e.stage_url as string}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary inline-flex items-center gap-1 text-xs hover:underline"
                      >
                        {t('Watch stage')}
                        <ExternalLink className="size-3" aria-label={t('Opens YouTube')} />
                      </a>
                    ) : (
                      // Trois réalités, trois libellés. « Stage video pending »
                      // les couvrait toutes : le fan ne pouvait pas distinguer
                      // une vidéo pas encore postée d'un passage qui n'a jamais
                      // eu lieu.
                      <span className="text-muted-foreground text-xs">
                        {nonDiffuse
                          ? t('Announced, no new stage')
                          : e.lineup_state === 'announced'
                            ? t('Announced')
                            : e.isBlocked
                              ? t('Blocked in your country')
                              : t('Stage video pending')}
                      </span>
                    )}
                  </div>
                  {videoId && (
                    <a
                      href={e.stage_url as string}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-hidden
                      tabIndex={-1}
                      className="shrink-0"
                    >
                      {/* hqdefault existe pour toute vidéo (maxres non garanti). */}
                      <Image
                        src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
                        alt=""
                        width={96}
                        height={54}
                        unoptimized
                        className="h-[54px] w-24 rounded-md object-cover"
                      />
                    </a>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Panel>
      <FeedbackDialog report className="text-xs" />
      {COMMUNITY_OPEN && (
        <CommentSection
          episodeId={episode.id}
          path={path}
          isAuthed={!!user}
          viewerId={viewerId}
          threads={commentThreads}
          initialSort="top"
        />
      )}
    </>
  )
}

export default async function ShowEpisodePage({
  params,
}: {
  params: Promise<{ show: string; day: string }>
}) {
  const t = await getT()
  const { show, day } = await params
  // Invariant soft-404 : seul await bloquant = check d'existence.
  const loaded = await loadEpisode(show, day)
  if (!loaded) notFound()
  const { descriptor, episode } = loaded

  const label = episode.episode_number
    ? `${episode.show_title} #${episode.episode_number}`
    : episode.show_title
  const path = `/show/${descriptor.id}/${episode.kst_day}`
  // Le jour va avec l'heure du visiteur : Inkigayo, le dimanche à 15 h 40 à Séoul, passe le
  // samedi soir à Los Angeles.
  const timeZone = await getViewerTimeZone()
  const dateLabel = dateFormat(INTL_LOCALES[t.locale], {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(episode.start_at))

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-6">
      <Breadcrumbs
        trail={[
          { name: t('Home'), path: '/' },
          { name: t('Music shows'), path: '/shows' },
          { name: episode.show_title, path: '/shows' },
          { name: label, path },
        ]}
      />
      <header className="flex items-start gap-3">
        <Image
          src={descriptor.iconUrl}
          alt=""
          width={56}
          height={56}
          unoptimized
          className="size-14 shrink-0 rounded-lg object-cover"
          aria-hidden
        />
        <div className="min-w-0">
          <h1 className="font-heading text-xl leading-tight font-extrabold tracking-[-0.02em]">
            {label}
          </h1>
          <p className="text-muted-foreground mt-0.5 text-[11px] font-medium">
            {dateAndTime(episode.start_at, dateLabel, timeZone, t)}
          </p>
        </div>
      </header>

      <Suspense fallback={null}>
        <EpisodeNav showId={descriptor.id} episode={episode} />
      </Suspense>

      <Suspense fallback={null}>
        <Winner episode={episode} />
      </Suspense>

      <Suspense
        fallback={
          <div className="space-y-3" aria-hidden>
            <Skeleton className="h-40 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
        }
      >
        <EpisodeBody episode={episode} path={path} />
      </Suspense>
    </div>
  )
}
