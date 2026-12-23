import Image from 'next/image'
import type { Route } from 'next'
import Link from 'next/link'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { FollowButton } from '@/components/follow-button'
import { faceCrop } from '@/lib/images/cloudinary'
import { groupHref } from '@/lib/events/href'
import { cn } from '@/lib/utils'
import type { GroupCardData } from '@/components/groups/group-card'

export interface TrendingEntry {
  group: GroupCardData
  isFollowing: boolean
  /** Pourquoi le groupe est « du moment » — résolu côté serveur (uniforme). */
  reason: string
}

// TRENDING (refonte 2026-07-11) : classé par signal DU MOMENT (imminence d'un
// event + récence d'une sortie — cf. page), plus par follows cumulés. Chaque
// ligne porte sa raison en sous-titre ; les follows restent en info
// secondaire. Le lien « All » (qui re-triait la même page) est retiré : sur
// ~80 groupes, le top 5 EST la liste trending.
//
// 2026-08-23 : le compteur de follows est retiré de la LIGNE (il restait de la
// version « classée par follows »). Sur 4 surfaces, il affichait « 1 follow »
// — l'avis d'un compte, présenté comme de la popularité. Les follows servent
// toujours de départage dans `pickTrending`, invisiblement ; la ligne porte
// déjà sa vraie raison en sous-titre (« Music show · D-2 »).
export function TrendingList({
  entries,
  isAuthed,
}: {
  entries: TrendingEntry[]
  isAuthed: boolean
}) {
  if (entries.length === 0) return null
  return (
    <Panel>
      {/* « In the spotlight » (audit §8.7) : le tri mesure l'IMMINENCE d'un
          event + la récence d'une sortie, pas l'audience — « Trending »
          promettait de la popularité. */}
      <PanelHeader label="In the spotlight" />
      <ol>
        {entries.map(({ group, isFollowing, reason }, i) => (
          <li key={group.id} className="relative border-b last:border-b-0">
            <Link
              href={groupHref(group) as Route}
              className="hover:bg-secondary/60 flex min-h-[44px] items-center gap-2.5 py-1.5 pr-12 pl-3 transition-colors"
            >
              <span
                className={cn(
                  'tabular w-4 shrink-0 text-[13px] font-bold',
                  i === 0 ? 'text-amber' : 'text-muted-foreground',
                )}
              >
                {i + 1}
              </span>
              {group.image_url ? (
                <Image
                  src={faceCrop(group.image_url, 64, 64)}
                  alt=""
                  width={32}
                  height={32}
                  unoptimized
                  className="size-8 shrink-0 rounded-[7px] object-cover"
                  aria-hidden
                />
              ) : (
                <span
                  className="bg-hover text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-[7px] text-xs font-bold"
                  aria-hidden
                >
                  {group.name[0]}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold">{group.name}</span>
                <span className="text-muted-foreground block truncate text-[11px]">{reason}</span>
              </span>
            </Link>
            <div className="absolute top-1/2 right-2 -translate-y-1/2">
              <FollowButton
                groupId={group.id}
                initialFollowing={isFollowing}
                isAuthed={isAuthed}
                subtle
              />
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  )
}
