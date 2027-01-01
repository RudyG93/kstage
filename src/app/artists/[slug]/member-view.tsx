import { Suspense } from 'react'
import type { Route } from 'next'
import { QueueRow } from '@/components/events/queue-row'
import { FeedbackDialog } from '@/components/feedback/feedback-dialog'
import { LinksBar } from '@/components/group/links-bar'
import { MvCard } from '@/components/group/mv-card'
import { StageCard } from '@/components/group/stage-card'
import { BiasButton } from '@/components/member/bias-button'
import { MemberFacts } from '@/components/member/member-facts'
import { MemberHero } from '@/components/member/member-hero'
import { MembersGrid } from '@/components/member/members-grid'
import { PhotoCredit } from '@/components/member/photo-credit'
import Link from '@/components/ui/link'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { getRatingsForEvents } from '@/lib/events/community'
import { groupHref } from '@/lib/events/href'
import { getGroupMvs, getGroupStages, getMemberMvs, getUpcomingEvents } from '@/lib/events/queries'
import { getT } from '@/lib/i18n/server'
import { maknaeOf } from '@/lib/members/birthday'
import { departure } from '@/lib/members/departure'
import { getCareerPath, getMembersForGroup } from '@/lib/members/queries'
import { getViewerTimeZone } from '@/lib/profiles/timezone'
import { getViewer } from '@/lib/supabase/viewer'
import { BodySkeleton } from './body-skeleton'
import { CareerSection, STATUS_LABELS } from './career-section'
import type { ArtistGroup, Member } from './types'

/** Page d'un membre de groupe : d'abord la personne, ensuite ce que fait son groupe. */
export async function MemberView({ member, group }: { member: Member; group: ArtistGroup }) {
  const t = await getT()
  // En pause lui-même, ou tout son groupe avec lui.
  const paused =
    member.status === 'active' && (member.on_hiatus || (group.on_hiatus && !group.disbanded_on))
  const status = paused ? 'On hiatus' : STATUS_LABELS[member.status]
  return (
    <div className="space-y-6 px-4 md:px-0">
      <MemberHero
        name={member.stage_name}
        // Parti, il n'est pas sur la photo du groupe : son initiale vaut mieux.
        photo={member.photo_url ?? (member.status === 'active' ? group.image_url : null)}
        color={group.color_hex ?? '#7d7aff'}
        group={{ name: group.name, href: groupHref(group) as Route, image: group.image_url }}
        status={[status && t(status), departure(member.former_reason, t)]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <>
            <Suspense fallback={null}>
              <Bias memberId={member.id} />
            </Suspense>
            <LinksBar links={member.links as Record<string, string> | null} compact />
          </>
        }
      />
      <Suspense fallback={<BodySkeleton />}>
        <MemberBody member={member} group={group} />
      </Suspense>
    </div>
  )
}

/** Le bias se garde dans le profil : sans compte, pas de bouton. */
async function Bias({ memberId }: { memberId: string }) {
  const { user, profile } = await getViewer()
  if (!user) return null
  return <BiasButton memberId={memberId} isBias={profile?.bias_member_id === memberId} />
}

async function MemberBody({ member, group }: { member: Member; group: ArtistGroup }) {
  const [t, timeZone, roster, ownClips, upcoming, stages, groupClips, career] = await Promise.all([
    getT(),
    getViewerTimeZone(),
    getMembersForGroup(group.id),
    getMemberMvs(member, group.id),
    getUpcomingEvents({ groupIds: [group.id], limit: 5 }),
    getGroupStages(group.id, 4),
    getGroupMvs(group.id, 6),
    getCareerPath(member.id),
  ])
  const active = roster.filter((other) => other.status === 'active')
  const others = active.filter((other) => other.id !== member.id)
  // Un clip déjà montré comme le sien n'est pas répété parmi ceux du groupe.
  const own = new Set(ownClips.map((mv) => mv.id))
  const moreClips = groupClips.rows.filter((mv) => !own.has(mv.id)).slice(0, 3)
  const ratings = await getRatingsForEvents([...ownClips, ...moreClips].map((mv) => mv.id))
  const groupPage = groupHref(group) as Route

  return (
    <>
      <MemberFacts
        member={member}
        debutDate={group.debut_date}
        isMaknae={maknaeOf(active) === member.id}
        timeZone={timeZone}
      />

      {others.length > 0 && (
        <section className="space-y-2">
          <h2 className="label-data">{t('{name} members', { name: group.name })}</h2>
          <MembersGrid members={others} groupColorHex={group.color_hex} />
        </section>
      )}

      {ownClips.length > 0 && (
        <section className="space-y-2">
          <h2 className="label-data">{t('MVs with {name}', { name: member.stage_name })}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {ownClips.map((mv) => (
              <MvCard key={mv.id} mv={mv} rating={ratings.get(mv.id)} timeZone={timeZone} />
            ))}
          </div>
        </section>
      )}

      {upcoming.length > 0 && (
        <Panel>
          <PanelHeader
            label={t('Upcoming for {name}', { name: group.name })}
            action={{ label: t('Calendar'), href: `/calendar?group=${group.slug}` }}
          />
          <div className="divide-y">
            {upcoming.map((event) => (
              <QueueRow key={event.id} event={event} timeZone={timeZone} />
            ))}
          </div>
        </Panel>
      )}

      {moreClips.length > 0 && (
        <section className="space-y-2">
          <SectionTitle all={groupPage}>
            {t('{name} music videos', { name: group.name })}
          </SectionTitle>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 max-sm:[&>:nth-child(3)]:hidden">
            {moreClips.map((mv) => (
              <MvCard key={mv.id} mv={mv} rating={ratings.get(mv.id)} timeZone={timeZone} />
            ))}
          </div>
        </section>
      )}

      {stages.rows.length > 0 && (
        <section className="space-y-2">
          <SectionTitle all={groupPage}>
            {t('Recent {name} stages', { name: group.name })}
          </SectionTitle>
          <div className="grid grid-cols-2 gap-[9px] md:grid-cols-4">
            {stages.rows.map((stage) => (
              <StageCard key={stage.id} stage={stage} />
            ))}
          </div>
        </section>
      )}

      <CareerSection career={career} currentSlug={member.slug ?? ''} />
      <PhotoCredit credit={member.photo_credit} />
      <FeedbackDialog report className="text-xs" />
    </>
  )
}

async function SectionTitle({ all, children }: { all: Route; children: string }) {
  const t = await getT()
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="label-data">{children}</h2>
      <Link
        href={all}
        className="label-data-inline text-primary hover:text-primary/80 text-xs font-semibold transition-colors"
      >
        {t('All →')}
      </Link>
    </div>
  )
}
