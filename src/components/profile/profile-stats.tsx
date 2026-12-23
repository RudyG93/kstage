import { Panel, PanelHeader } from '@/components/ui/panel'
import { COMMUNITY_OPEN } from '@/lib/features'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

// Bloc stats du profil : panneau sobre, 4 stats. La ligne texte « Ult group …
// · bias … » a été retirée (2026-07-12, retour Rudy) : les pickers Favorite/
// Bias juste en dessous montrent déjà ces infos visuellement.
export function ProfileStats({
  following,
  rated,
  avg,
  likes,
}: {
  following: number
  rated: number
  avg: number | null
  likes: number
}) {
  const t = useT()
  return (
    <Panel>
      <PanelHeader label={t('Stats')} />
      <div className="grid auto-cols-fr grid-flow-col items-stretch divide-x">
        <Stat label={t('Following')} value={String(following)} />
        {COMMUNITY_OPEN && (
          <>
            <Stat label={t('Rated')} value={String(rated)} />
            <Stat
              label={t('Avg')}
              value={avg !== null ? avg.toFixed(1) : '—'}
              accent="text-amber"
            />
          </>
        )}
        <Stat label={t('Likes')} value={String(likes)} accent="text-rose" />
      </div>
    </Panel>
  )
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="flex min-h-[56px] flex-col items-center justify-center gap-1 p-2.5">
      <span className={cn('tabular text-lg leading-none font-bold', accent)}>{value}</span>
      <span className="label-data-inline text-faint text-[11px]">{label}</span>
    </div>
  )
}
