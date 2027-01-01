'use client'

import { useDeferredValue, useMemo, type ReactNode } from 'react'
import { Search } from 'lucide-react'
import { GroupCard } from '@/components/groups/group-card'
import { GroupsGrid, type GroupGridItem } from '@/components/groups/groups-grid'
import { SpotlightLine } from '@/components/group/spotlight-line'
import { GroupSort } from '@/components/home/group-sort'
import { hideKeyboard } from '@/components/search/hide-keyboard'
import { useAliases } from '@/components/search/use-aliases'
import { useKeptState } from '@/hooks/use-kept-state'
import type { SpotlightNews } from '@/lib/groups/spotlight'
import { findByName } from '@/lib/search/by-name'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

export type TabKey = 'groups' | 'solo'

export interface GroupsTabData {
  items: GroupGridItem[]
  /** Les plus confidentiels (`lib/groups/prominence`) : à la recherche, ou sur demande. */
  discreet: GroupGridItem[]
  /** « Sous les projecteurs », par référence aux `items` (pas de 2e copie dans le HTML). */
  spotlight: { groupId: string; news: SpotlightNews }[]
}

/**
 * La page Groupes : chercher, retrouver les siens, voir qui sort quelque chose,
 * puis tout l'annuaire. Pendant une recherche, il ne reste que les résultats.
 *
 * Tout se joue dans le navigateur (onglets, recherche) : le serveur a envoyé les
 * deux listes. L'adresse suit l'onglet, pour pouvoir la partager.
 */
export function GroupsTabs({
  initialTab,
  sort,
  timeZone,
  followedIds,
  tabs,
  myGroups,
}: {
  initialTab: TabKey
  sort: string
  timeZone: string
  followedIds: string[]
  tabs: Record<TabKey, GroupsTabData>
  myGroups: ReactNode
}) {
  const t = useT()
  const [tab, setTab] = useKeptState<TabKey>('tab', initialTab)
  const [query, setQuery] = useKeptState('query', '')
  const needle = useDeferredValue(query).trim()
  const aliases = useAliases(needle !== '')
  const { items, discreet, spotlight } = tabs[tab]
  const [showsDiscreet, setShowsDiscreet] = useKeptState('lesser-known', false)
  const followed = useMemo(() => new Set(followedIds), [followedIds])

  // Les deux onglets à la fois : on cherche un nom, sans savoir s'il est « solo ».
  const found = useMemo(
    () =>
      needle
        ? findByName(
            [tabs.groups.items, tabs.solo.items, tabs.groups.discreet, tabs.solo.discreet].flat(),
            needle,
            ({ group }) => ({ ...group, aliases: aliases.get(group.slug) }),
          )
        : [],
    [tabs, needle, aliases],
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
    <div className="min-w-0 flex-1 space-y-5">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-heading text-2xl font-bold tracking-tight">{t('Groups')}</h1>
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
        </div>
        <form className="relative" onSubmit={hideKeyboard}>
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('Search groups…')}
            aria-label={t('Search groups')}
            className="border-input bg-background focus-visible:ring-ring/50 h-11 w-full rounded-lg border pr-3 pl-9 text-sm outline-none focus-visible:ring-2"
          />
        </form>
      </div>

      {needle ? (
        found.length === 0 ? (
          <p className="text-muted-foreground py-12 text-center text-sm">
            {t('No group matches “{query}”.', { query: query.trim() })}
          </p>
        ) : (
          <GroupsGrid
            key={needle}
            name={needle}
            items={found}
            timeZone={timeZone}
            followedIds={followed}
          />
        )
      ) : (
        <>
          {/* Bord à bord sur téléphone, comme sur l'accueil. */}
          {myGroups ? (
            <div className="-mx-3 md:mx-0">{myGroups}</div>
          ) : (
            <p className="text-muted-foreground text-sm">
              {t('Tap a heart to follow a group. Its dates join your calendar.')}
            </p>
          )}

          {spotlight.length > 0 && (
            <section>
              <h2 className="text-sm font-semibold">{t('In the spotlight')}</h2>
              <p className="text-muted-foreground mt-0.5 text-xs">
                {t('New releases, from the most followed artists first.')}
              </p>
              <ul className="-mx-3 mt-2.5 flex snap-x scrollbar-none gap-[9px] overflow-x-auto px-3 md:mx-0 md:grid md:grid-cols-5 md:px-0">
                {spotlight.map(({ groupId, news }) => {
                  const item = items.find((it) => it.group.id === groupId)
                  return (
                    item && (
                      <li
                        key={groupId}
                        className="w-[38vw] shrink-0 snap-start scroll-ml-3 md:w-auto"
                      >
                        <GroupCard
                          group={item.group}
                          href={item.href}
                          isFollowing={followed.has(groupId)}
                          timeZone={timeZone}
                          note={<SpotlightLine news={news} />}
                          priority
                        />
                      </li>
                    )
                  )
                })}
              </ul>
            </section>
          )}

          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold">
                {tab === 'solo'
                  ? t('All soloists ({n})', { n: items.length })
                  : t('All groups ({n})', { n: items.length })}
              </h2>
              <GroupSort value={sort} />
            </div>
            <GroupsGrid
              key={tab}
              name={tab}
              items={items}
              timeZone={timeZone}
              followedIds={followed}
            />
          </section>

          {discreet.length > 0 &&
            (showsDiscreet ? (
              <section className="space-y-2.5">
                <h2 className="text-sm font-semibold">
                  {t('Lesser-known artists ({n})', { n: discreet.length })}
                </h2>
                <GroupsGrid
                  key={tab}
                  name={`${tab}, lesser-known`}
                  items={discreet}
                  timeZone={timeZone}
                  followedIds={followed}
                />
              </section>
            ) : (
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full"
                onClick={() => setShowsDiscreet(true)}
              >
                {t('Show {n} lesser-known artists', { n: discreet.length })}
              </Button>
            ))}
        </>
      )}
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
  children: ReactNode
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
