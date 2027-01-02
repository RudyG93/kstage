'use client'

import { ReleaseList } from '@/components/events/release-list'
import { MineToggle } from '@/components/ui/mine-toggle'
import { useKeptState } from '@/hooks/use-kept-state'
import type { ComebackEntry } from '@/lib/events/comeback-months'
import { useT } from '#i18n'

/**
 * Les sorties d'un mois. Mois en cours : ce qui arrive d'abord, puis ce qui est sorti, du plus
 * récent au plus ancien.
 */
export function MonthReleases({
  entries,
  today,
  mine,
}: {
  entries: readonly ComebackEntry[]
  /** « YYYY-MM-DD », en Corée. */
  today: string
  /** Les sorties de mes groupes et de leurs solistes. `null` : le visiteur n'en suit aucun. */
  mine: readonly string[] | null
}) {
  const t = useT()
  const [wantsMine, setWantsMine] = useKeptState('mine', false)
  // Le choix reste quand on revient ; sans plus rien suivre, il laisserait une page vide, sans bouton.
  const isMine = wantsMine && mine !== null
  const shown = isMine ? entries.filter(({ id }) => mine.includes(id)) : entries
  const upcoming = shown.filter(({ day }) => day >= today)
  const released = shown.filter(({ day }) => day < today)
  const split = upcoming.length > 0 && released.length > 0
  return (
    <>
      {mine && <MineToggle isMine={isMine} onChange={setWantsMine} />}
      {shown.length === 0 && (
        <p className="text-muted-foreground text-sm">{t('Nothing from your groups this month.')}</p>
      )}
      {split && <h2 className="text-base font-bold">{t('Coming up')}</h2>}
      <ReleaseList entries={upcoming} dayAs={split ? 'h3' : 'h2'} />
      {split && <h2 className="pt-3 text-base font-bold">{t('Already out')}</h2>}
      <ReleaseList
        entries={split ? released.toReversed() : released}
        isPast
        dayAs={split ? 'h3' : 'h2'}
      />
    </>
  )
}
