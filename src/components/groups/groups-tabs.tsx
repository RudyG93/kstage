'use client'

import { useMemo, useState } from 'react'
import { GroupCard } from '@/components/groups/group-card'
import { GroupsGrid, type GroupGridItem } from '@/components/groups/groups-grid'
import { GroupSort } from '@/components/home/group-sort'
import { TrendingList, type TrendingEntry } from '@/components/group/trending-list'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

export type TabKey = 'groups' | 'solo'

export interface GroupsTabData {
  items: GroupGridItem[]
  /** Top 5 « du moment » — par référence aux `items` (pas de 2e copie flight). */
  trending: { groupId: string; reason: string }[]
}

/**
 * Bascule Groups/Solo 100 % client (retour Rudy 2026-07-17 : les onglets
 * `<Link ?tab=>` re-rendaient toute la page serveur → switch lent). Le RSC
 * précharge les DEUX jeux de données ; ici on ne fait que choisir lequel
 * afficher — même philosophie que la recherche de GroupsGrid et le tri des
 * commentaires. L'URL reste sync (deep-link partageable) via replaceState,
 * sans round-trip ni entrée d'historique par clic.
 *
 * Dégraissage flight (audit perf 2026-08-20) : le serveur sérialisait chaque
 * item 3× (items + followedItems + trendingEntries) × 2 onglets → 127 Ko de
 * RSC inline. Désormais UNE liste par onglet + les follows en liste d'ids ;
 * « Following » et « In the spotlight » sont DÉRIVÉS ici.
 */
export function GroupsTabs({
  initialTab,
  sort,
  timeZone,
  followedIds,
  tabs,
}: {
  initialTab: TabKey
  sort: string
  timeZone: string
  followedIds: string[]
  tabs: Record<TabKey, GroupsTabData>
}) {
  const t = useT()
  const [tab, setTab] = useState<TabKey>(initialTab)
  const data = tabs[tab]

  const followedSet = useMemo(() => new Set(followedIds), [followedIds])
  const followedItems = useMemo(
    () => data.items.filter((it) => followedSet.has(it.group.id)),
    [data.items, followedSet],
  )
  const trendingEntries = useMemo(
    () =>
      data.trending.flatMap(({ groupId, reason }): TrendingEntry[] => {
        const it = data.items.find((i) => i.group.id === groupId)
        return it
          ? [
              {
                group: it.group,
                isFollowing: followedSet.has(groupId),
                reason,
              },
            ]
          : []
      }),
    [data.items, data.trending, followedSet],
  )

  const select = (next: TabKey) => {
    setTab(next)
    const params = new URLSearchParams(window.location.search)
    if (next === 'solo') params.set('tab', 'solo')
    else params.delete('tab')
    const qs = params.toString()
    window.history.replaceState(null, '', qs ? `/groups?${qs}` : '/groups')
  }

  return (
    <div className="min-w-0 flex-1 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-[17px] font-extrabold tracking-[-0.01em]">
          {t('Groups')}
        </h1>
        <div className="flex items-center gap-2">
          <nav
            aria-label={t('Filter by kind')}
            className="bg-secondary inline-flex gap-0.5 rounded-md border p-0.5"
          >
            <SegmentButton active={tab === 'groups'} onClick={() => select('groups')}>
              {t('Groups')}
            </SegmentButton>
            <SegmentButton active={tab === 'solo'} onClick={() => select('solo')}>
              {t('Solo')}
            </SegmentButton>
          </nav>
          <GroupSort value={sort} />
        </div>
      </div>

      {followedItems.length > 0 && (
        <section className="space-y-2">
          <span className="label-data">{t('Following ({n})', { n: followedItems.length })}</span>
          <div className="grid grid-cols-2 gap-[9px] md:grid-cols-3">
            {followedItems.map((item, i) => (
              <GroupCard
                key={item.group.slug}
                {...item}
                isFollowing
                timeZone={timeZone}
                priority={i < 8}
              />
            ))}
          </div>
        </section>
      )}

      <TrendingList entries={trendingEntries} />

      <section className="space-y-2">
        <span className="label-data">
          {tab === 'solo'
            ? t('All soloists ({n})', { n: data.items.length })
            : t('All groups ({n})', { n: data.items.length })}
        </span>
        {/* Sans section « Following » au-dessus, les 1res tuiles de la grille
            sont la LCP → priority sur les 8 premières. */}
        <GroupsGrid
          items={data.items}
          timeZone={timeZone}
          followedIds={followedSet}
          priorityCount={followedItems.length === 0 ? 8 : 0}
        />
      </section>
    </div>
  )
}

function SegmentButton({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'label-data-inline focus-visible:ring-ring/50 cursor-pointer rounded-sm px-2.5 py-1.5 text-xs transition-colors outline-none focus-visible:ring-2',
        active ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}
