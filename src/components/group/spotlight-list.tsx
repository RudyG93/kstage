import Image from 'next/image'
import type { Route } from 'next'
import Link from '@/components/ui/link'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { FollowButton } from '@/components/follow-button'
import { faceCrop } from '@/lib/images/cloudinary'
import { groupHref } from '@/lib/events/href'
import type { SpotlightNews } from '@/lib/groups/spotlight'
import { SpotlightLine } from './spotlight-line'
import type { GroupCardData } from '@/components/groups/group-card'
import { useT } from '#i18n'

export interface SpotlightEntry {
  group: GroupCardData
  isFollowing: boolean
  news: SpotlightNews
}

/** Pas de numéros : c'est une sélection, pas un classement. Règle : `lib/groups/spotlight`. */
export function SpotlightList({ entries }: { entries: SpotlightEntry[] }) {
  const t = useT()
  if (entries.length === 0) return null
  return (
    <Panel>
      <PanelHeader label={t('In the spotlight')} />
      <ul>
        {entries.map(({ group, isFollowing, news }) => (
          <li key={group.id} className="relative border-b last:border-b-0">
            <Link
              href={groupHref(group) as Route}
              className="hover:bg-secondary/60 flex min-h-[44px] items-center gap-2.5 py-1.5 pr-12 pl-3 transition-colors"
            >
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
                <SpotlightLine news={news} />
              </span>
            </Link>
            <div className="absolute top-1/2 right-2 -translate-y-1/2">
              <FollowButton
                groupId={group.id}
                name={group.name}
                initialFollowing={isFollowing}
                look="row"
              />
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  )
}
