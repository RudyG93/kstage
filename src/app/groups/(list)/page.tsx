import type { Route } from 'next'
import { Suspense } from 'react'
import { GroupStrip } from '@/components/home/group-strip'
import { Rail, RailStack } from '@/components/rails/rail-stack'
import { NewGroupsBlock, PromotingNowBlock } from '@/components/rails/discovery-blocks'
import { ShowWinsBlock } from '@/components/rails/recap-blocks'
import { RailSkeleton } from '@/components/ui/rail-skeleton'
import { GroupsTabs, type GroupsTabData, type TabKey } from '@/components/groups/groups-tabs'
import { getNonSoloGroupsCached, getSoloArtistsCached } from '@/lib/groups/queries'
import {
  getLastReleaseByGroupCached,
  getNextEventForAllGroupsCached,
  getSpotlightReleases,
} from '@/lib/events/queries'
import { isDebut } from '@/lib/events/hero'
import { getFollowedGroupIds } from '@/lib/follows/queries'
import { getSoloists } from '@/lib/follows/soloists'
import { activityLabel, activityOf, withHomeReleases } from '@/lib/groups/activity'
import { byFame } from '@/lib/groups/order'
import { pickSpotlight } from '@/lib/groups/spotlight'
import { getViewerTimeZone } from '@/lib/profiles/timezone'
import { getYoutubeFans } from '@/lib/sources/queries'
import { getT } from '@/lib/i18n/server'

export async function generateMetadata() {
  const t = await getT()
  return {
    title: t('Groups'),
    description: t(
      'Every k-pop group and soloist: next comebacks, music videos, concerts and birthdays.',
    ),
  }
}

/** `popular` : les groupes en activité d'abord, du plus suivi au moins suivi sur YouTube. */
const SORT_KEYS = ['popular', 'az', 'za'] as const
type SortKey = (typeof SORT_KEYS)[number]

export default async function GroupsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; sort?: string }>
}) {
  const sp = await searchParams
  const initialTab: TabKey = sp.tab === 'solo' ? 'solo' : 'groups'
  const activeSort: SortKey = SORT_KEYS.find((key) => key === sp.sort) ?? 'popular'

  // Tout ce qui est identique pour tous vient du cache ; seuls les groupes
  // suivis, la langue et le fuseau sont propres au visiteur. Les deux onglets
  // partent ensemble : la bascule est instantanée.
  const [
    t,
    groups,
    soloists,
    nextEvents,
    ownReleases,
    memberships,
    releases,
    fans,
    followedIds,
    timeZone,
  ] = await Promise.all([
    getT(),
    getNonSoloGroupsCached(),
    getSoloArtistsCached(),
    getNextEventForAllGroupsCached(),
    getLastReleaseByGroupCached(),
    getSoloists(),
    getSpotlightReleases(),
    getYoutubeFans(),
    getFollowedGroupIds(),
    getViewerTimeZone(),
  ])
  const lastReleases = withHomeReleases(ownReleases, memberships)

  type Listed = (typeof groups)[number]
  const compare = {
    popular: byFame(fans, lastReleases),
    az: (a: Listed, b: Listed) => a.name.localeCompare(b.name),
    za: (a: Listed, b: Listed) => b.name.localeCompare(a.name),
  }[activeSort]

  // Seulement ce que la tuile affiche : tout ceci part dans le HTML.
  const toItems = (items: typeof groups | typeof soloists) =>
    [...items].sort(compare).map((item) => {
      const next = nextEvents.get(item.id)
      return {
        group: {
          id: item.id,
          slug: item.slug,
          artist_slug: item.artist_slug,
          name: item.name,
          color_hex: item.color_hex,
          image_url: item.image_url,
        },
        href:
          'memberSlug' in item && item.memberSlug
            ? (`/artists/${item.memberSlug}` as Route)
            : undefined,
        nextEvent: next
          ? {
              type: next.type,
              status: next.status,
              start_at: next.start_at,
              isDebut: isDebut(next.start_at, item.debut_date),
            }
          : null,
        activity: activityLabel(activityOf(item, lastReleases.get(item.id)), t),
      }
    })
  const toTabData = (all: typeof groups | typeof soloists): GroupsTabData => {
    const items = all.filter((item) => !item.discreet)
    return {
      items: toItems(items),
      discreet: toItems(all.filter((item) => item.discreet)),
      spotlight: pickSpotlight(items, releases, fans, t, timeZone).map(({ item, news }) => ({
        groupId: item.id,
        news,
      })),
    }
  }

  const followed = [...groups, ...soloists].filter((g) => followedIds.has(g.id))

  return (
    <div className="mx-auto w-full max-w-[1400px] px-3 py-4 md:px-4 md:py-6">
      <div className="flex flex-col gap-6 lg:flex-row">
        <GroupsTabs
          initialTab={initialTab}
          sort={activeSort}
          timeZone={timeZone}
          followedIds={[...followedIds]}
          tabs={{ groups: toTabData(groups), solo: toTabData(soloists) }}
          myGroups={
            followed.length > 0 && (
              <GroupStrip groups={followed} busyIds={busyThisWeek(nextEvents)} canAdd={false} />
            )
          }
        />

        <Rail className="lg:w-80">
          <Suspense fallback={<RailSkeleton />}>
            <RailStack>
              <ShowWinsBlock />
              <NewGroupsBlock />
              <PromotingNowBlock />
            </RailStack>
          </Suspense>
        </Rail>
      </div>
    </div>
  )
}

/** Les groupes qui ont quelque chose dans les 7 prochains jours. */
function busyThisWeek(nextEvents: ReadonlyMap<string, { start_at: string }>): Set<string> {
  const limit = new Date(Date.now() + 7 * 86_400_000).toISOString()
  return new Set([...nextEvents].filter(([, e]) => e.start_at < limit).map(([id]) => id))
}
