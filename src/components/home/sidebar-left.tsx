import type { Route } from 'next'
import type { ReactNode } from 'react'
import Link from '@/components/ui/link'
import Image from 'next/image'
import { faceCrop } from '@/lib/images/cloudinary'
import { getGroupFollowCounts, getGroups } from '@/lib/groups/queries'
import { getFollowedGroupIds } from '@/lib/follows/queries'
import { getFollowedReach, getSoloists, withSoloists } from '@/lib/follows/soloists'
import { getUpcomingEventCountsByGroup } from '@/lib/events/queries'
import { getUpcomingAnniversaryCountsByGroup } from '@/lib/events/anniversaries'
import { getViewerTimeZone } from '@/lib/profiles/timezone'
import { getViewer } from '@/lib/supabase/viewer'
import { groupHref } from '@/lib/events/href'
import { getT } from '@/lib/i18n/server'

// Cap d'affichage des groupes suivis dans le rail (au-delà : lien « + N more »
// vers le profil). Limite d'affichage neutre, indépendante du compte.
const SIDEBAR_MAX_FOLLOWS = 10

export async function SidebarLeft({
  groupFilter,
  showFilters = true,
}: {
  // Slot optionnel injecté dans la section Filters (filtre Group du calendrier).
  groupFilter?: ReactNode
  // /groups réutilise le template SANS le bloc Filters.
  showFilters?: boolean
}) {
  const t = await getT()
  const followedIds = await getFollowedGroupIds()
  const groups = await getGroups()
  // « +X more » pointe vers le profil (où vit la liste des groupes suivis).
  // getViewer() réutilise l'aller-retour auth déjà payé par le layout.
  const { user, profile } = await getViewer()
  const timeZone = await getViewerTimeZone()
  const reach = await getFollowedReach()
  const [followCount, counts, annivCounts, soloists] = await Promise.all([
    getGroupFollowCounts(),
    getUpcomingEventCountsByGroup([...reach]),
    getUpcomingAnniversaryCountsByGroup([...followedIds], 90, timeZone),
    getSoloists(),
  ])
  // Sans compte, pas de profil : la liste complète vit en tête de /groups.
  const profileHref = (profile?.username ? `/u/${profile.username}` : '/groups') as Route
  const followed = groups
    .filter((g) => followedIds.has(g.id))
    .sort(
      (a, b) =>
        (followCount.get(b.id) ?? 0) - (followCount.get(a.id) ?? 0) || a.name.localeCompare(b.name),
    )
  const sum = (numbers: Iterable<number>) => [...numbers].reduce((total, n) => total + n, 0)
  // Un groupe compte aussi ses anniversaires, et ce que ses membres sortent en solo.
  const countFor = (id: string) =>
    (annivCounts.get(id) ?? 0) +
    sum([...withSoloists([id], soloists)].map((one) => counts.get(one) ?? 0))
  const totalUpcoming = sum(counts.values()) + sum(annivCounts.values())

  const visibleFollowed = followed.slice(0, SIDEBAR_MAX_FOLLOWS)
  const hiddenCount = followed.length - visibleFollowed.length

  return (
    <div className="space-y-6">
      {showFilters && groupFilter && (
        /* hidden lg:block : en mobile le filtre vit AVANT la grille
           (MobileGroupFilter) — pas de doublon. */
        <section className="bg-card hidden rounded-lg border p-4 lg:block">
          <div className="mb-3">
            <span className="label-data">{t('Filters')}</span>
          </div>
          {/* Filtre groupe/artiste (Calendar). Le filtre de type vit désormais
              dans les chips de la page Calendar (Data Desk). */}
          {groupFilter}
        </section>
      )}

      <section className="bg-card rounded-lg border p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="label-data">{t('My groups')}</span>
          <Link href="/groups" className="text-muted-foreground hover:text-foreground text-xs">
            {t('manage')}
          </Link>
        </div>
        {followed.length === 0 ? (
          <div className="space-y-2">
            <p className="text-muted-foreground text-sm">
              {t('Pick a few and this becomes your calendar.')} {!user && t('No account needed.')}
            </p>
            <Link
              href="/onboarding"
              className="text-foreground text-sm underline underline-offset-4"
            >
              {t('Pick your groups')}
            </Link>
          </div>
        ) : (
          <>
            <ul className="space-y-0.5">
              {visibleFollowed.map((group) => (
                <li key={group.id}>
                  <Link
                    href={groupHref(group) as Route}
                    className="hover:bg-hover -mx-2 flex h-10 items-center gap-2.5 rounded-md px-2 transition-colors"
                  >
                    {group.image_url ? (
                      <Image
                        src={faceCrop(group.image_url, 48, 48)}
                        alt=""
                        width={24}
                        height={24}
                        className="size-6 shrink-0 rounded-[7px] object-cover"
                        aria-hidden
                      />
                    ) : (
                      <span
                        className="flex size-6 shrink-0 items-center justify-center rounded-[7px] text-[11px] font-bold"
                        style={
                          group.color_hex
                            ? { backgroundColor: `${group.color_hex}24`, color: group.color_hex }
                            : undefined
                        }
                        aria-hidden
                      >
                        {group.name[0]}
                      </span>
                    )}
                    <span className="flex-1 truncate text-sm font-medium">{group.name}</span>
                    <span className="tabular text-faint text-xs">{countFor(group.id)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {hiddenCount > 0 && (
              <Link
                href={profileHref}
                className="text-muted-foreground hover:text-foreground mt-2 inline-block text-xs underline underline-offset-4"
              >
                + {t('{n} more', { n: hiddenCount })}
              </Link>
            )}
          </>
        )}
      </section>

      {followed.length > 0 && (
        <p className="tabular text-muted-foreground px-2 text-xs">
          {t.count(followed.length, '{n} group', '{n} groups')} ·{' '}
          {t('{n} upcoming', { n: totalUpcoming })}
        </p>
      )}
    </div>
  )
}
