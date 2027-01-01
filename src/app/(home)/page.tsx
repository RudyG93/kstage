import { Suspense } from 'react'
import { ClipPoster } from '@/components/events/clip-poster'
import { ComebackPoster } from '@/components/events/comeback-poster'
import { FreshDrops } from '@/components/home/fresh-drops'
import { GroupStrip } from '@/components/home/group-strip'
import { Landing } from '@/components/home/landing'
import { ReminderSlot } from '@/components/home/reminder-slot'
import { YourWeek } from '@/components/home/your-week'
import { TrackView } from '@/components/analytics/track-view'
import { buildAgenda } from '@/lib/events/agenda'
import { getUpcomingAnniversaries } from '@/lib/events/anniversaries'
import { localDayKey } from '@/lib/events/date'
import { foldEvents } from '@/lib/events/grouping'
import { isComeback } from '@/lib/events/hero'
import { getAllMvs, getEventsCount, getGroupMvs, getUpcomingEvents } from '@/lib/events/queries'
import { getFollowedGroupIds } from '@/lib/follows/queries'
import { getFollowedReach, getSoloists, withTheirGroups } from '@/lib/follows/soloists'
import { getGroupsCached } from '@/lib/groups/queries'
import { getViewerTimeZone } from '@/lib/profiles/timezone'
import { getYoutubeFans } from '@/lib/sources/queries'
import { getViewer } from '@/lib/supabase/viewer'
import { getT } from '@/lib/i18n/server'

const FRESH_DROPS = 4

/**
 * L'accueil répond à trois questions, dans cet ordre : quel est mon prochain
 * comeback (l'affiche), que se passe-t-il cette semaine, qu'est-ce qui vient de
 * sortir. Le reste vit sur sa page. Rien chez les groupes suivis : on montre tout
 * le monde, et les titres le disent.
 */
export default async function Home({ searchParams }: { searchParams: Promise<{ src?: string }> }) {
  const t = await getT()
  const [{ user }, followedIds] = await Promise.all([getViewer(), getFollowedGroupIds()])

  // Sans compte mais avec des groupes choisis : même accueil qu'un compte.
  if (!user && followedIds.size === 0) {
    const [groups, previewRaw, recentMvs, eventsCount, subscriberCounts, anonTimeZone] =
      await Promise.all([
        getGroupsCached(),
        // limit 12 puis groupement : un épisode multi-groupes ne doit pas manger
        // les 4 slots du preview avant de se replier en 1 carte.
        getUpcomingEvents({ limit: 12 }),
        getAllMvs({ limit: 4 }),
        getEventsCount(),
        getYoutubeFans(),
        getViewerTimeZone(),
      ])
    const previewEvents = foldEvents(previewRaw)
    return (
      <Landing
        groups={groups}
        previewEvents={previewEvents}
        recentMvs={recentMvs}
        eventsCount={eventsCount}
        subscriberCounts={subscriberCounts}
        timeZone={anonTimeZone}
      />
    )
  }

  const ids = [...followedIds]
  const hasGroups = ids.length > 0
  const [timeZone, reach, soloists] = await Promise.all([
    getViewerTimeZone(),
    getFollowedReach(),
    getSoloists(),
  ])
  const groupIds = [...reach]
  const [{ src }, groups, myEvents, myConcerts, myBirthdays, myMvs, allEvents, allMvs] =
    await Promise.all([
      searchParams,
      getGroupsCached(),
      hasGroups ? getUpcomingEvents({ groupIds }) : [],
      hasGroups ? getUpcomingEvents({ groupIds, types: ['concert'] }) : [],
      getUpcomingAnniversaries(ids, 90, timeZone),
      // Un de plus : le premier peut monter à l'affiche.
      hasGroups ? getAllMvs({ groupIds, limit: FRESH_DROPS + 1 }) : [],
      getUpcomingEvents({ limit: 30 }),
      getAllMvs({ limit: FRESH_DROPS + 1 }),
    ])

  const myDates = [...myEvents, ...myConcerts, ...myBirthdays]
  const mine = foldEvents(myDates.toSorted((a, b) => a.start_at.localeCompare(b.start_at)))
  const comeback = mine.find(isComeback) ?? (hasGroups ? null : allEvents.find(isComeback))
  const latestMv = myMvs[0] ?? allMvs[0]
  // Sans teaser, l'affiche prend l'image du dernier clip du groupe.
  const needsImage = comeback && !comeback.teaser_url
  const comebackMv = needsImage ? (await getGroupMvs(comeback.group_id, 1)).rows[0] : null

  const posterId = comeback ? comeback.id : latestMv?.id
  const drops = [...new Map([...myMvs, ...allMvs].map((mv) => [mv.id, mv])).values()]
    .filter((mv) => mv.id !== posterId)
    .slice(0, FRESH_DROPS)

  const isGlobal = mine.length === 0
  // Le comeback à l'affiche y reste : sans lui, « Rien dans les sept jours » mentirait.
  const agenda = buildAgenda(isGlobal ? foldEvents(allEvents) : mine, timeZone)
  const busyIds = withTheirGroups(busyThisWeek(myDates, timeZone), soloists)

  return (
    <>
      {/* North-star : ouverture du calendrier perso = home
          connectée avec ≥1 follow. Dédup 1/jour côté serveur ; composant
          client monté = visite réelle (pas un prefetch). */}
      {hasGroups && (
        <TrackView
          event="calendar_opened"
          props={{ surface: 'home', ...(src === 'push' ? { src: 'push' } : {}) }}
        />
      )}
      {hasGroups && !isGlobal && (
        <TrackView event="personal_calendar_ready" props={{ surface: 'home' }} />
      )}
      <h1 className="sr-only">{t('Your k-pop calendar')}</h1>
      <div className="mx-auto w-full max-w-6xl space-y-6 py-4 md:space-y-8 md:px-4 md:py-6">
        <GroupStrip groups={groups.filter((g) => followedIds.has(g.id))} busyIds={busyIds} />

        {comeback ? (
          <ComebackPoster
            event={comeback}
            latestMvUrl={comebackMv?.source_url}
            timeZone={timeZone}
            size="hero"
            isFollowing={followedIds.has(comeback.group_id)}
          />
        ) : (
          latestMv && (
            <ClipPoster
              mv={latestMv}
              label={myMvs.length > 0 ? t('Latest from your groups') : t('Latest drop')}
              timeZone={timeZone}
              size="hero"
            />
          )
        )}

        <div className="grid grid-cols-1 gap-8 px-3 md:px-0 lg:grid-cols-2 lg:gap-12">
          <YourWeek agenda={agenda} timeZone={timeZone} isGlobal={isGlobal} />
          <FreshDrops mvs={drops} timeZone={timeZone} />
        </div>

        <div className="space-y-3 px-3 md:px-0">
          <Suspense fallback={null}>
            <ReminderSlot />
          </Suspense>
        </div>
      </div>
    </>
  )
}

/** Les groupes qui ont quelque chose dans les 7 prochains jours. */
function busyThisWeek(
  events: readonly { group_id: string; start_at: string }[],
  timeZone: string,
): Set<string> {
  const limit = new Date(Date.now() + 7 * 86_400_000).toISOString()
  const lastDay = localDayKey(limit, timeZone)
  return new Set(
    events.filter((e) => localDayKey(e.start_at, timeZone) < lastDay).map((e) => e.group_id),
  )
}
