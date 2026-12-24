import { Disc3Icon, PlayIcon } from 'lucide-react'
import type { SpotlightNews } from '@/lib/groups/spotlight'
import { useT } from '#i18n'

/** « ▶ Love Riot · il y a 6 j » : un clip ou un disque, son titre, quand. */
export function SpotlightLine({ news }: { news: SpotlightNews }) {
  const t = useT()
  return (
    <span className="text-muted-foreground flex min-w-0 items-center gap-1 text-[11px]">
      {news.isClip ? (
        <PlayIcon className="size-2.5 shrink-0 fill-current" role="img" aria-label={t('MV')} />
      ) : (
        <Disc3Icon className="size-3 shrink-0" role="img" aria-label={t('Release')} />
      )}
      <span className="truncate">{news.title}</span>
      <span className="shrink-0">· {news.when}</span>
    </span>
  )
}
