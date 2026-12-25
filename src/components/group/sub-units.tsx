import type { Route } from 'next'
import { GroupThumb } from '@/components/events/group-thumb'
import Link from '@/components/ui/link'
import { groupHref } from '@/lib/events/href'
import type { UnitGroup } from '@/lib/groups/sub-units'
import { useT } from '#i18n'

/** Les sous-unités d'un groupe, sous ses membres. */
export function SubUnits({ units }: { units: readonly UnitGroup[] }) {
  const t = useT()
  if (units.length === 0) return null
  return (
    <section className="space-y-2">
      <h2 className="label-data">{t('Sub-units ({n})', { n: units.length })}</h2>
      <ul className="flex flex-wrap gap-2">
        {units.map((unit) => (
          <li key={unit.id}>
            <Link
              href={groupHref(unit) as Route}
              className="bg-card hover:bg-hover focus-visible:ring-ring/50 flex items-center gap-2.5 rounded-lg border p-1.5 pr-4 text-sm font-semibold transition-colors outline-none focus-visible:ring-2"
            >
              <GroupThumb name={unit.name} imageUrl={unit.image_url} />
              {unit.name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
