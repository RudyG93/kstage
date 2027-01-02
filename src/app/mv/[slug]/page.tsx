import { cache, Suspense } from 'react'
import type { Route } from 'next'
import { notFound } from 'next/navigation'
import Image from 'next/image'
import Link from '@/components/ui/link'
import type { Metadata } from 'next'
import { Disc3 } from 'lucide-react'
import { faceCrop } from '@/lib/images/cloudinary'
import { getViewer } from '@/lib/supabase/viewer'
import {
  getEventBySlug,
  getEventRatingSummary,
  getLikeSummary,
  getRatingsForEvents,
} from '@/lib/events/community'
import { getCommentsForEvent } from '@/lib/comments/queries'
import { buildCommentThreads, sortThreads, type SortMode } from '@/lib/comments/tree'
import {
  getGroupMvs,
  getMvsReleasedAround,
  getOtherVersions,
  getStagesAfterRelease,
} from '@/lib/events/queries'
import { getReleaseOfClip } from '@/lib/comebacks/queries'
import { COMMUNITY_OPEN } from '@/lib/features'
import { OtherVersions } from '@/components/mv/other-versions'
import { extractYouTubeId } from '@/lib/events/youtube-id'
import { dayMonthYear } from '@/lib/events/date'
import { artistOf } from '@/lib/events/listen'
import { displayEventTitle, displaySongTitle } from '@/lib/events/title'
import { getViewerTimeZone } from '@/lib/profiles/timezone'
import { JsonLd } from '@/components/seo/json-ld'
import { Breadcrumbs } from '@/components/seo/breadcrumbs'
import { Panel } from '@/components/ui/panel'
import { Skeleton } from '@/components/ui/skeleton'
import { YouTubeEmbed } from '@/components/mv/youtube-embed'
import { RatingSlider } from '@/components/mv/rating-slider'
import { RatingHistogram } from '@/components/mv/rating-histogram'
import { LikeButton } from '@/components/mv/like-button'
import { MvCard } from '@/components/group/mv-card'
import { StageCard } from '@/components/group/stage-card'
import { MIN_RATINGS_SHOWN } from '@/lib/events/labels'
import { MvRightRail } from '@/components/mv/mv-right-rail'
import { PageRails } from '@/components/layout/page-rails'
import { RailStack } from '@/components/rails/rail-stack'
import { SpotlightBlock } from '@/components/rails/discovery-blocks'
import { CommentSection } from '@/components/mv/comments/comment-section'
import { groupHref } from '@/lib/events/href'
import { getT } from '@/lib/i18n/server'
import { videoLabel } from '@/lib/scrapers/song-key'
import { visitorCountry } from '@/lib/visitor-country'

async function loadMv(slug: string) {
  const event = await getEventBySlug(slug)
  if (!event || event.type !== 'mv' || !event.slug) return null
  return event
}

type LoadedMv = NonNullable<Awaited<ReturnType<typeof loadMv>>>

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const t = await getT()
  const { slug } = await params
  const event = await loadMv(slug)
  if (!event) return { title: t('MV not found') }
  const group = event.groups
  const title = displaySongTitle(event.title, group.name)
  const artist = artistOf(event)
  // Pas la description YouTube : elle est faite de liens et de hashtags, c'est
  // ce que Google affichait sous le résultat.
  const description = t(
    'Watch {title} by {artist}, released {date}. Live stages, other versions and more MVs on KStage.',
    { title, artist, date: dayMonthYear(event.start_at, t.locale) },
  )
  return {
    title: `${title} — ${artist} · ${videoLabel(event, t)}`,
    description,
    // Tier `candidate` : les MVs d'une identité encore ambiguë
    // ne s'indexent pas — cohérent avec la page groupe et le sitemap.
    ...(group?.confidence === 'candidate' ? { robots: { index: false, follow: true } } : {}),
  }
}

// Catalogue du groupe (rail droit desktop + grille mobile) : fetch UNIQUE
// partagé entre les deux sections streamées — cache() dédoublonne par args.
const getRailData = cache(async (groupId: string, excludeId: string) => {
  const { rows: groupMvs } = await getGroupMvs(groupId, 9)
  const railMvs = groupMvs.filter((m) => m.id !== excludeId)
  const ratings = await getRatingsForEvents(railMvs.map((m) => m.id))
  return { railMvs, ratings }
})

/** Rail droit streamé — catalogue du groupe, repli SidebarRight si vide. */
async function MvRail({
  groupId,
  groupSlug,
  groupArtistSlug,
  groupName,
  excludeId,
}: {
  groupId: string
  groupSlug: string
  groupArtistSlug: string | null
  groupName: string
  excludeId: string
}) {
  const [{ railMvs, ratings }, timeZone] = await Promise.all([
    getRailData(groupId, excludeId),
    getViewerTimeZone(),
  ])
  // Repli sans catalogue : JAMAIS l'ancien SidebarRight — ses blocs émettent
  // des liens /mv/[slug] pouvant être la page courante (cas prouvé en prod :
  // ONE PACT « U SO HOT », seul MV de son groupe ET dans le top-10 Recent
  // comebacks ~10 jours — la page se liait elle-même). Spotlight = liens
  // /groups/* uniquement, groupe courant exclu.
  if (railMvs.length === 0)
    return (
      <RailStack>
        <SpotlightBlock excludeSlug={groupSlug} />
      </RailStack>
    )
  return (
    <MvRightRail
      groupName={groupName}
      groupSlug={groupSlug}
      groupArtistSlug={groupArtistSlug}
      mvs={railMvs.slice(0, 9)}
      ratings={ratings}
      timeZone={timeZone}
    />
  )
}

function MvBodySkeleton() {
  return (
    <div className="min-h-svh space-y-3" aria-hidden>
      <Skeleton className="h-7 w-2/3" />
      <Skeleton className="h-4 w-44" />
      <Skeleton className="h-36 w-full rounded-lg" />
      <Skeleton className="h-24 w-full rounded-lg" />
    </div>
  )
}

/**
 * Corps de la page : tout ce qui dépend du viewer ou de
 * données lourdes (notes, like, commentaires, catalogue) — streamé sous
 * Suspense APRÈS que le shell (player) a peint. Le statut HTTP est déjà
 * décidé (loadMv + notFound dans la page) : pas de soft-404 possible.
 */
async function MvBody({
  event,
  videoId,
  title,
  slug,
  sort,
}: {
  event: LoadedMv
  videoId: string | null
  title: string
  slug: string
  sort: SortMode
}) {
  const t = await getT()
  const group = event.groups
  const { user: viewer } = await getViewer()
  const viewerId = viewer?.id ?? null
  const isAuthed = viewer != null

  const [rating, like, flatComments, timeZone, railData, versions, stages, around, release] =
    await Promise.all([
      getEventRatingSummary(event.id),
      getLikeSummary(event.id, viewerId),
      getCommentsForEvent(event.id, viewerId),
      getViewerTimeZone(),
      group?.slug
        ? getRailData(event.group_id, event.id)
        : Promise.resolve({
            railMvs: [],
            ratings: new Map<string, { avg: number; count: number }>(),
          }),
      group
        ? getOtherVersions({
            id: event.id,
            group_id: event.group_id,
            title: event.title,
            groupName: group.name,
          })
        : Promise.resolve([]),
      getStagesAfterRelease(event.group_id, event.start_at),
      getMvsReleasedAround(event),
      group ? getReleaseOfClip(event, group) : null,
    ])
  const commentThreads = sortThreads(buildCommentThreads(flatComments), sort)
  // « More from {group} » : grille mobile (le rail droit couvre le desktop).
  const moreFromGroup = railData.railMvs.slice(0, 4)

  const dateLabel = dayMonthYear(event.start_at, t.locale, timeZone)

  return (
    <>
      <Breadcrumbs
        trail={[
          { name: t('Home'), path: '/' },
          { name: t('Drops'), path: '/mvs' },
          ...(group?.slug && group.name ? [{ name: group.name, path: groupHref(group) }] : []),
          { name: title, path: `/mv/${event.slug}` },
        ]}
      />
      {videoId && (
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'VideoObject', // seul type vidéo éligible aux rich results
            name: title,
            description: `${title} — music video by ${artistOf(event)}, with its live stages and other versions.`,
            thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            uploadDate: event.start_at,
            embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
            // MÊME seuil que le panneau visible : Google exige que le contenu
            // balisé soit affiché, et servir aux crawlers la note d'UNE personne
            // qu'on vient de retirer de l'écran est précisément ce qu'on refuse.
            ...(rating.count >= MIN_RATINGS_SHOWN && rating.avg !== null
              ? {
                  aggregateRating: {
                    '@type': 'AggregateRating',
                    ratingValue: Number(rating.avg.toFixed(2)),
                    bestRating: 10,
                    ratingCount: rating.count,
                  },
                }
              : {}),
          }}
        />
      )}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-xl font-extrabold tracking-[-0.02em] text-balance">
            {title}
          </h1>
          <p className="text-muted-foreground mt-1 flex items-center gap-1.5 text-[11px]">
            <Link
              href={groupHref(group ?? {}) as Route}
              className="hover:text-foreground inline-flex items-center gap-1.5 font-medium"
            >
              {group?.image_url ? (
                <Image
                  src={faceCrop(group.image_url, 40, 40)}
                  alt=""
                  width={20}
                  height={20}
                  unoptimized
                  className="size-5 rounded-full object-cover"
                  aria-hidden
                />
              ) : null}
              {artistOf(event)}
            </Link>
            <span aria-hidden>·</span> {videoLabel(event, t)} · {dateLabel}
          </p>
          {release && (
            <Link
              href={`/comeback/${release.slug}` as Route}
              className="hover:bg-hover mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors"
            >
              <Disc3 className="size-3.5" aria-hidden />
              {t('The comeback: {title}', {
                title: displayEventTitle(release.title, group?.name, null, 'release'),
              })}
            </Link>
          )}
        </div>
        <LikeButton
          eventId={event.id}
          slug={slug}
          initialLiked={like.liked}
          count={like.count}
          isAuthed={isAuthed}
        />
      </header>

      {/* Panneau notation : moyenne + histogramme SEULEMENT au-delà du seuil,
          puis slider. En dessous, « — / 10 · 0 ratings » + 20 barres
          vides s'affichaient sur les 3 173 pages MV : un score absent présenté
          comme un score, et une anti-preuve sociale sur tout le catalogue. Le
          slider, lui, reste toujours là — c'est l'appel à l'action. */}
      {COMMUNITY_OPEN && (
        <Panel>
          {rating.count >= MIN_RATINGS_SHOWN ? (
            <div className="flex items-center justify-between gap-4 p-3.5">
              <div>
                <div className="flex items-baseline gap-1">
                  <span className="tabular text-[32px] leading-none font-bold">
                    {rating.avg!.toFixed(1)}
                  </span>
                  <span className="text-muted-foreground text-xs">/ 10</span>
                </div>
                <p className="tabular text-muted-foreground mt-1 text-[11px]">
                  {t.count(rating.count, '{n} rating', '{n} ratings')}
                </p>
              </div>
              <RatingHistogram scores={rating.scores} />
            </div>
          ) : null}
          <div className={rating.count >= MIN_RATINGS_SHOWN ? 'border-t p-3.5' : 'p-3.5'}>
            <RatingSlider
              eventId={event.id}
              slug={event.slug as string}
              initialScore={rating.userScore}
              isAuthed={isAuthed}
            />
          </div>
        </Panel>
      )}

      {stages.length > 0 && (
        <section className="space-y-2">
          <h2 className="label-data">{t('On music shows ({n})', { n: stages.length })}</h2>
          <div className="grid grid-cols-2 gap-[9px] sm:grid-cols-4">
            {stages.map((stage) => (
              <StageCard key={stage.id} stage={stage} />
            ))}
          </div>
        </section>
      )}

      <OtherVersions videos={versions} timeZone={timeZone} />

      {/* lg:hidden : sur desktop le catalogue vit dans le rail droit. */}
      {moreFromGroup.length > 0 && (
        <section className="space-y-2 lg:hidden">
          <div className="flex items-baseline justify-between">
            <h2 className="label-data">{t('More from {name}', { name: group?.name ?? '' })}</h2>
            <Link
              href={groupHref(group ?? {}) as Route}
              className="label-data-inline text-primary hover:text-primary/80 text-xs font-semibold transition-colors"
            >
              {t('All MVs →')}
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-[9px] sm:grid-cols-4">
            {moreFromGroup.map((mv) => (
              <MvCard
                key={mv.id}
                mv={mv}
                rating={railData.ratings.get(mv.id)}
                timeZone={timeZone}
              />
            ))}
          </div>
        </section>
      )}

      {around.length > 0 && (
        <section className="space-y-2">
          <h2 className="label-data">{t('Released around the same time')}</h2>
          <div className="grid grid-cols-2 gap-[9px] sm:grid-cols-4">
            {around.map((mv) => (
              <MvCard key={mv.id} mv={mv} timeZone={timeZone} />
            ))}
          </div>
        </section>
      )}

      {COMMUNITY_OPEN && (
        <CommentSection
          eventId={event.id}
          slug={event.slug as string}
          isAuthed={isAuthed}
          viewerId={viewerId}
          threads={commentThreads}
          initialSort={sort}
          ratingsByUser={rating.scoreByUser}
        />
      )}
    </>
  )
}

export default async function MvPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ sort?: string }>
}) {
  const t = await getT()
  const { slug } = await params
  // Invariant soft-404 : le SEUL await bloquant est ce check
  // d'existence (getEventBySlug est mémoïsé, partagé avec generateMetadata).
  // notFound() tombe AVANT tout streaming → un slug bidon répond un vrai 404.
  const event = await loadMv(slug)
  if (!event) notFound()

  const sp = await searchParams
  const sort: SortMode = sp.sort === 'new' ? 'new' : 'top'
  const group = event.groups
  const videoId = extractYouTubeId(event.source_url)
  const title = displaySongTitle(event.title, group?.name)
  const country = await visitorCountry()
  const isBlocked = country !== null && event.video_blocked_in?.includes(country)

  return (
    // Rails latéraux : My groups à gauche (connecté),
    // catalogue du groupe à droite — les deux streamés par PageRails.
    <PageRails
      right={
        group?.slug ? (
          <MvRail
            groupId={event.group_id}
            groupSlug={group.slug}
            groupArtistSlug={group.artist_slug}
            groupName={group.name}
            excludeId={event.id}
          />
        ) : undefined
      }
    >
      <div className="mx-auto w-full max-w-4xl">
        <div className="space-y-3">
          {/* SHELL immédiat : player full-bleed — peint dès le premier
              flush, le reste de la page streame dessous. */}
          <div className="relative">
            {videoId ? (
              <div className="overflow-hidden md:rounded-lg [&_iframe]:!rounded-none md:[&_iframe]:!rounded-lg">
                <YouTubeEmbed videoId={videoId} title={title} />
              </div>
            ) : (
              <div className="bg-muted text-muted-foreground flex aspect-video w-full items-center justify-center text-sm md:rounded-lg">
                {t('Video unavailable')}
              </div>
            )}
            {isBlocked && (
              <p className="text-muted-foreground mt-2 px-3 text-xs md:px-0">
                {t('Blocked in your country')}
              </p>
            )}
          </div>

          <div className="space-y-3 px-3 md:px-0">
            <Suspense fallback={<MvBodySkeleton />}>
              <MvBody event={event} videoId={videoId} title={title} slug={slug} sort={sort} />
            </Suspense>
          </div>
        </div>
      </div>
    </PageRails>
  )
}
