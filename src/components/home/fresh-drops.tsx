import { MvCard } from '@/components/group/mv-card'
import { SectionTitle } from '@/components/home/section-title'
import type { MvEvent } from '@/lib/events/queries'
import { useT } from '#i18n'

/** Les derniers clips : ceux des groupes suivis d'abord. */
export function FreshDrops({ mvs, timeZone }: { mvs: readonly MvEvent[]; timeZone: string }) {
  const t = useT()
  if (mvs.length === 0) return null
  return (
    <section>
      <SectionTitle title={t('Fresh drops')} action={{ label: t('All drops'), href: '/mvs' }} />
      <div className="grid grid-cols-2 gap-[9px]">
        {mvs.map((mv) => (
          <MvCard key={mv.id} mv={mv} timeZone={timeZone} />
        ))}
      </div>
    </section>
  )
}
