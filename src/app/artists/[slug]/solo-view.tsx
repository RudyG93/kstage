import { Suspense } from 'react'
import type { Route } from 'next'
import { FeedbackDialog } from '@/components/feedback/feedback-dialog'
import { TourDates } from '@/components/concerts/tour-dates'
import { ClipPoster } from '@/components/events/clip-poster'
import { ComebackPoster } from '@/components/events/comeback-poster'
import { QueueRow } from '@/components/events/queue-row'
import { FollowButton } from '@/components/follow-button'
import { ArtistHero } from '@/components/group/artist-hero'
import { CollapsibleMvs } from '@/components/group/collapsible-mvs'
import { Discography } from '@/components/group/discography'
import { LinksBar } from '@/components/group/links-bar'
import { StageCard } from '@/components/group/stage-card'
import { MemberFacts } from '@/components/member/member-facts'
import { PhotoCredit } from '@/components/member/photo-credit'
import { PerformanceVideos } from '@/components/mv/other-versions'
import Link from '@/components/ui/link'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { getDiscs } from '@/lib/discs/queries'
import { getUpcomingAnniversaries } from '@/lib/events/anniversaries'
import { getRatingsForEvents } from '@/lib/events/community'
import { getUpcomingConcerts } from '@/lib/events/concerts'
import { foldEvents } from '@/lib/events/grouping'
import { isComeback } from '@/lib/events/hero'
import { groupHref } from '@/lib/events/href'
import {
  getGroupMvs,
  getGroupStages,
  getUpcomingEvents,
  getVideosWithoutMv,
} from '@/lib/events/queries'
import { getFollowedGroupIds } from '@/lib/follows/queries'
import { groupBannerSrc } from '@/lib/groups/banner'
import { getT } from '@/lib/i18n/server'
import { getCareerPath } from '@/lib/members/queries'
import { getViewerTimeZone } from '@/lib/profiles/timezone'
import { BodySkeleton } from './body-skeleton'
import { CareerSection } from './career-section'
import type { ArtistGroup, Member } from './types'

/**
 * Page d'un ou une soliste. En base, c'est un « groupe » à une personne
 * (`is_solo`), relié à sa fiche dans son groupe d'origine s'il y en a un : Jennie
 * n'a qu'une page, et la grille de BLACKPINK y mène.
 */
export async function SoloView({ member, group }: { member: Member; group: ArtistGroup }) {
  // Sa photo dit mieux qui c'est que le carré Spotify, si la bannière manque.
  const banner = groupBannerSrc({ ...group, image_url: member.photo_url ?? group.image_url })
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-6 md:px-0">
      <ArtistHero
        name={member.stage_name}
        image={banner}
        meta={group.agency}
        tags={
          <Suspense fallback={null}>
            <HomeGroups member={member} />
          </Suspense>
        }
        follow={
          <Suspense fallback={null}>
            <SoloFollow groupId={group.id} />
          </Suspense>
        }
      />
      <LinksBar links={group.links as Record<string, string> | null} />
      <MemberFacts
        member={member}
        debutDate={group.debut_date}
        timeZone={await getViewerTimeZone()}
      />
      <Suspense fallback={<BodySkeleton />}>
        <SoloBody member={member} group={group} />
      </Suspense>
    </div>
  )
}

/** Le ou les groupes dont cette personne fait aussi partie. */
async function HomeGroups({ member }: { member: Member }) {
  const career = await getCareerPath(member.id)
  return career
    .filter((step) => step.slug !== member.slug)
    .map(({ id, groups }) => (
      <Link
        key={id}
        href={groupHref(groups) as Route}
        className="bg-page/75 hover:bg-page rounded-full px-3 py-1 text-xs font-semibold transition-colors"
      >
        {groups.name}
      </Link>
    ))
}

async function SoloFollow({ groupId }: { groupId: string }) {
  const followedIds = await getFollowedGroupIds()
  return (
    <FollowButton groupId={groupId} initialFollowing={followedIds.has(groupId)} iconOnly large />
  )
}

/** Ses sorties, son programme, sa carrière : streamé après la tête de page. */
async function SoloBody({ member, group }: { member: Member; group: ArtistGroup }) {
  const t = await getT()
  // timeZone avant le reste : les anniversaires se calculent dans le jour civil
  // du viewer (comme getGroupPageData sur la page groupe).
  const timeZone = await getViewerTimeZone()
  const [dbEvents, stagesRes, mvsRes, performances, career, anniversaries, concerts, discs] =
    await Promise.all([
      getUpcomingEvents({ groupSlug: group.slug, limit: 20 }),
      getGroupStages(group.slug),
      getGroupMvs(group.slug, 48),
      getVideosWithoutMv(group.id),
      getCareerPath(member.id),
      // La page groupe fusionne les anniversaires depuis toujours ; la vue solo,
      // non — et comme /groups/[slug] redirige les solos ici, c'était LEUR seule
      // page. Un soliste sans event programmé affichait « No upcoming events »
      // pendant que le compteur « N upcoming » et le calendrier lui comptaient
      // son anniversaire.
      getUpcomingAnniversaries([group.id], 90, timeZone),
      getUpcomingConcerts({ groupId: group.id }),
      getDiscs(group.id),
    ])
  const events = foldEvents(
    [...dbEvents, ...anniversaries].sort((a, b) => a.start_at.localeCompare(b.start_at)),
  )
  const { rows: stages, total: stageTotal } = stagesRes
  const { rows: mvs, total: mvTotal } = mvsRes
  const ratings = await getRatingsForEvents(mvs.map((m) => m.id))

  // Même tête de page que les groupes : la sortie du moment, jamais répétée dessous.
  const comeback = events.find(isComeback)
  const featuredMv = comeback ? null : mvs[0]
  const gridMvs = featuredMv ? mvs.slice(1) : mvs
  const otherEvents = events.filter((e) => e !== comeback)

  return (
    <>
      {comeback ? (
        <ComebackPoster
          event={comeback}
          label={t('Next comeback')}
          latestMvUrl={mvs[0]?.source_url}
          timeZone={timeZone}
          size="feature"
        />
      ) : (
        featuredMv && (
          <ClipPoster mv={featuredMv} label={t('Latest clip')} timeZone={timeZone} size="feature" />
        )
      )}

      <Panel>
        <PanelHeader
          label={t('Upcoming')}
          action={{ label: t('Calendar'), href: `/calendar?group=${group.slug}` }}
        />
        {otherEvents.length === 0 ? (
          <p className="text-muted-foreground px-3 py-6 text-center text-sm">
            {t('Nothing scheduled yet.')}
          </p>
        ) : (
          <div className="divide-y">
            {otherEvents.slice(0, 8).map((event) => (
              <QueueRow key={event.id} event={event} timeZone={timeZone} />
            ))}
          </div>
        )}
      </Panel>

      <TourDates concerts={concerts} />

      <Discography artist={group.name} discs={discs} />

      {gridMvs.length > 0 && (
        <section className="space-y-3">
          <h2 className="label-data">
            {featuredMv ? t('More MVs ({n})', { n: mvTotal - 1 }) : t('MVs ({n})', { n: mvTotal })}
          </h2>
          <CollapsibleMvs mvs={gridMvs} ratings={ratings} timeZone={timeZone} />
          {mvTotal > mvs.length && (
            <p className="text-muted-foreground text-[11px]">
              {t('Showing the {n} most recent.', { n: mvs.length })}
            </p>
          )}
        </section>
      )}

      <PerformanceVideos videos={performances} timeZone={timeZone} />

      {/* Passages music-show diffusés — même manque que sur la page groupe
          (2026-08-21) : la section events ne montre que l'À VENIR. */}
      {stages.length > 0 && (
        <section className="space-y-3">
          <h2 className="label-data">{t('Stages ({n})', { n: stageTotal })}</h2>
          <div className="grid grid-cols-2 gap-[9px] sm:grid-cols-3 md:grid-cols-4">
            {stages.map((stage) => (
              <StageCard key={stage.id} stage={stage} />
            ))}
          </div>
          {stageTotal > stages.length && (
            <p className="text-muted-foreground text-[11px]">
              {t('Showing the {n} most recent.', { n: stages.length })}
            </p>
          )}
        </section>
      )}

      <CareerSection career={career} currentSlug={member.slug ?? ''} />
      <PhotoCredit credit={member.photo_credit} />
      <FeedbackDialog report className="text-xs" />
    </>
  )
}
