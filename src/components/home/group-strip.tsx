import type { Route } from 'next'
import Image from 'next/image'
import { Plus } from 'lucide-react'
import Link from '@/components/ui/link'
import { groupHref } from '@/lib/events/href'
import { faceCrop } from '@/lib/images/cloudinary'
import type { GroupSummary } from '@/lib/groups/queries'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

const circle = 'flex size-[60px] items-center justify-center overflow-hidden rounded-full'

/**
 * Les groupes suivis, en portraits à faire défiler. L'anneau signale ceux qui ont
 * quelque chose de prévu cette semaine ; ils passent devant.
 */
export function GroupStrip({
  groups,
  busyIds,
  canAdd = true,
}: {
  groups: readonly GroupSummary[]
  busyIds: ReadonlySet<string>
  /** « Ajouter » mène à la page Groupes : inutile quand on y est déjà. */
  canAdd?: boolean
}) {
  const t = useT()
  const sorted = groups.toSorted(
    (a, b) => Number(busyIds.has(b.id)) - Number(busyIds.has(a.id)) || a.name.localeCompare(b.name),
  )
  return (
    <section>
      <h2 className="text-muted-foreground px-3 pb-2 text-xs font-semibold md:px-0">
        {t('My groups')}
      </h2>
      <ul className="flex scrollbar-none gap-3 overflow-x-auto px-3 pb-1 md:px-0">
        {sorted.map((group) => {
          const busy = busyIds.has(group.id)
          return (
            <li key={group.id} className="w-[68px] shrink-0">
              <Link
                href={groupHref(group) as Route}
                className="group focus-visible:ring-ring/50 flex flex-col items-center gap-1.5 rounded-lg outline-none focus-visible:ring-2"
              >
                <span
                  className={cn(
                    'rounded-full border-2 p-0.5',
                    busy ? 'border-primary' : 'border-border',
                  )}
                >
                  <span className={cn(circle, 'bg-hover')}>
                    {group.image_url ? (
                      <Image
                        src={faceCrop(group.image_url, 120, 120)}
                        alt=""
                        width={60}
                        height={60}
                        unoptimized
                        className="size-full object-cover"
                      />
                    ) : (
                      <span className="text-lg font-bold" aria-hidden>
                        {group.name[0]}
                      </span>
                    )}
                  </span>
                </span>
                <span className="w-full truncate text-center text-[11px] font-medium">
                  {group.name}
                  {busy && <span className="sr-only">{t(', something this week')}</span>}
                </span>
              </Link>
            </li>
          )
        })}
        {canAdd && (
          <li className="w-[68px] shrink-0">
            <Link
              href="/groups"
              className="focus-visible:ring-ring/50 flex flex-col items-center gap-1.5 rounded-lg outline-none focus-visible:ring-2"
            >
              <span className="rounded-full border-2 border-dashed p-0.5">
                <span className={circle}>
                  <Plus className="text-muted-foreground size-5" aria-hidden />
                </span>
              </span>
              <span className="text-muted-foreground text-[11px] font-medium">{t('Add')}</span>
            </Link>
          </li>
        )}
      </ul>
    </section>
  )
}
