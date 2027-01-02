import { Suspense } from 'react'
import type { Metadata, Route } from 'next'
import { notFound } from 'next/navigation'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { ComebackHero } from '@/components/comeback/comeback-hero'
import { Milestones } from '@/components/comeback/milestones'
import { TrackList } from '@/components/comeback/track-list'
import { VideoShelf } from '@/components/comeback/video-shelf'
import { WikiCredit } from '@/components/events/date-credit'
import { FeedbackDialog } from '@/components/feedback/feedback-dialog'
import { MvCard } from '@/components/group/mv-card'
import { StageCard } from '@/components/group/stage-card'
import { PageRails } from '@/components/layout/page-rails'
import { Breadcrumbs } from '@/components/seo/breadcrumbs'
import { JsonLd } from '@/components/seo/json-ld'
import { WinRow } from '@/components/show/win-row'
import Link from '@/components/ui/link'
import { Skeleton } from '@/components/ui/skeleton'
import { releaseKinds } from '@/lib/comebacks/kinds'
import { getRelease, getStory, type ComebackStory, type Release } from '@/lib/comebacks/queries'
import { isWorthIndexing } from '@/lib/comebacks/story'
import { coveredMonths, monthLabel, monthSlug } from '@/lib/events/comeback-months'
import { dayMonthYear, eventZone, isOut, kstDayKey, shortDate } from '@/lib/events/date'
import { artistOf, singerOf } from '@/lib/events/listen'
import { displayEventTitle } from '@/lib/events/title'
import { getFollowedGroupIds } from '@/lib/follows/queries'
import { useT } from '#i18n'
import { getT } from '@/lib/i18n/server'
import { getViewerTimeZone } from '@/lib/profiles/timezone'

const titleOf = (release: { title: string }, groupName: string) =>
  displayEventTitle(release.title, groupName, null, 'release')

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const t = await getT()
  const { slug } = await params
  const release = await getRelease(slug)
  if (!release) return { title: t('Comeback not found') }
  const { groups: group } = release
  const name = titleOf(release, group.name)
  const artist = artistOf(release)
  const story = await getStory(release)
  // « Motto — ITZY » était aussi le titre de la page du clip.
  const kind = releaseKinds(release, story, t).at(-1) ?? t('Comeback')
  const description = t(
    '{title} by {artist}, {date}: track list, teasers, MV, music show stages and wins.',
    {
      title: name,
      artist,
      date: dayMonthYear(release.start_at, t.locale, eventZone(release, 'Asia/Seoul')),
    },
  )
  const isThin = !isWorthIndexing(story)
  return {
    title: `${name} — ${artist} · ${kind}`,
    description,
    ...(isThin || group.confidence === 'candidate'
      ? { robots: { index: false, follow: true } }
      : {}),
  }
}

export default async function ComebackPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  // Avant tout envoi : une adresse inconnue doit répondre 404, pas une page vide.
  const release = await getRelease(slug)
  if (!release) notFound()
  return (
    <PageRails>
      <div className="mx-auto w-full max-w-4xl space-y-4 px-3 md:px-0">
        <Suspense fallback={<ComebackSkeleton />}>
          <Comeback release={release} />
        </Suspense>
      </div>
    </PageRails>
  )
}

function ComebackSkeleton() {
  return (
    <div className="min-h-svh space-y-4" aria-hidden>
      <Skeleton className="h-[320px] w-full rounded-xl" />
      <Skeleton className="h-14 w-full rounded-lg" />
      <Skeleton className="h-64 w-full rounded-lg" />
    </div>
  )
}

async function Comeback({ release }: { release: Release }) {
  const [t, story, timeZone, followed] = await Promise.all([
    getT(),
    getStory(release),
    getViewerTimeZone(),
    getFollowedGroupIds(),
  ])
  const { groups: group } = release
  const title = titleOf(release, group.name)
  // En vente, ou son clip est en ligne : c'est sorti, même si personne n'en a donné l'heure.
  const hasOwnClip = story.clips.some(
    (clip) => kstDayKey(clip.start_at) >= kstDayKey(release.start_at),
  )
  const isReleased = Boolean(story.listen) || hasOwnClip || isOut(release, 'Asia/Seoul')

  const trackList = <TrackList tracks={story.tracks} />
  const teasers = (
    <VideoShelf
      title={t('Teasers ({n})', { n: story.teasers.length })}
      // Avant la sortie, c'est le dernier qu'on vient voir.
      videos={isReleased ? story.teasers : story.teasers.toReversed()}
    />
  )
  return (
    <>
      <ComebackData release={release} story={story} title={title} />
      <ComebackHero
        release={release}
        story={story}
        isOut={isReleased}
        timeZone={timeZone}
        isFollowing={followed.has(release.group_id)}
      />
      <Milestones steps={story.milestones} today={kstDayKey(new Date().toISOString())} />

      {!isReleased && teasers}
      {trackList}

      {/* Un seul clip : l'affiche y mène déjà. */}
      {story.clips.length > 1 && (
        <Cards title={t('MVs ({n})', { n: story.clips.length })}>
          {story.clips.map((clip) => (
            <MvCard key={clip.id} mv={clip} timeZone={timeZone} />
          ))}
        </Cards>
      )}

      {story.wins.length > 0 && (
        <section className="space-y-2">
          <h2 className="label-data">{t('Wins ({n})', { n: story.wins.length })}</h2>
          {story.wins.map((win) => (
            <WinRow
              key={`${win.show_title} ${win.kst_day}`}
              win={win}
              date={shortDate(`${win.kst_day}T00:00:00Z`, t.locale, 'UTC')}
            />
          ))}
        </section>
      )}
      {story.stages.length > 0 && (
        <Cards title={t('On music shows ({n})', { n: story.stages.length })}>
          {story.stages.map((stage) => (
            <StageCard key={stage.id} stage={stage} />
          ))}
        </Cards>
      )}

      {isReleased && teasers}
      <VideoShelf
        title={t('More videos ({n})', { n: story.videos.length })}
        videos={story.videos}
      />

      <Siblings release={release} story={story} />
      {story.notes && <WikiCredit page={story.notes.wiki_page} />}
      <FeedbackDialog report className="text-xs" />
    </>
  )
}

function Cards({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="label-data">{title}</h2>
      <div className="grid grid-cols-2 gap-[9px] sm:grid-cols-4">{children}</div>
    </section>
  )
}

/** Les sorties voisines de l'artiste, et toutes celles du mois. */
function Siblings({ release, story }: { release: Release; story: ComebackStory }) {
  const t = useT()
  const [year, month] = kstDayKey(release.start_at).split('-').map(Number)
  const hasMonthPage = coveredMonths(new Date()).some((m) => m.year === year && m.month === month)
  const name = release.groups.name
  const link =
    'hover:bg-hover flex min-h-11 min-w-0 items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors'
  return (
    <nav aria-label={t('Other comebacks')} className="space-y-2">
      <div className="grid grid-cols-2 gap-[9px]">
        {story.previous ? (
          <Link href={`/comeback/${story.previous.slug}` as Route} className={link}>
            <ChevronLeft className="text-muted-foreground size-4 shrink-0" aria-hidden />
            <span className="min-w-0">
              <span className="text-muted-foreground block text-[11px]">{t('Before')}</span>
              <span className="block truncate font-semibold">{titleOf(story.previous, name)}</span>
            </span>
          </Link>
        ) : (
          <span />
        )}
        {story.next && (
          <Link
            href={`/comeback/${story.next.slug}` as Route}
            className={`${link} justify-end text-right`}
          >
            <span className="min-w-0">
              <span className="text-muted-foreground block text-[11px]">{t('After')}</span>
              <span className="block truncate font-semibold">{titleOf(story.next, name)}</span>
            </span>
            <ChevronRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
          </Link>
        )}
      </div>
      {hasMonthPage && (
        <Link
          href={`/comebacks/${monthSlug({ year, month })}` as Route}
          className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center text-sm underline underline-offset-4 transition-colors"
        >
          {t('K-pop comebacks in {month}', { month: monthLabel({ year, month }, t.locale) })}
        </Link>
      )}
    </nav>
  )
}

/** Ce que Google lit : le disque, sa date et ses titres. */
function ComebackData({
  release,
  story,
  title,
}: {
  release: Release
  story: ComebackStory
  title: string
}) {
  const t = useT()
  const name = singerOf(release.title, release.groups)?.name ?? release.groups.name
  return (
    <>
      <Breadcrumbs
        trail={[
          { name: t('Home'), path: '/' },
          { name: t('Comebacks'), path: '/comebacks' },
          { name: title, path: `/comeback/${release.slug}` },
        ]}
      />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'MusicAlbum',
          name: title,
          byArtist: { '@type': 'MusicGroup', name },
          datePublished: kstDayKey(release.start_at),
          ...(story.tracks.length > 0
            ? {
                numTracks: story.tracks.length,
                track: story.tracks.map(({ title: song }, i) => ({
                  '@type': 'MusicRecording',
                  position: i + 1,
                  name: song,
                })),
              }
            : {}),
        }}
      />
    </>
  )
}
