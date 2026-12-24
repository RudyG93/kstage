import type { MvEvent } from '@/lib/events/queries'
import { displaySongTitle } from '@/lib/events/title'
import { versionLabel } from '@/lib/scrapers/song-key'
import { useT } from '#i18n'
import { VideoStrip } from './video-strip'

interface Props {
  videos: readonly MvEvent[]
  timeZone: string
}

/** Page d'un clip : remix, performance, version japonaise de la même chanson. */
export function OtherVersions({ videos, timeZone }: Props) {
  const t = useT()
  return (
    <VideoStrip
      title={t('Other versions ({n})', { n: videos.length })}
      videos={videos}
      caption={(v) => (v.mv_kind === 'main' ? t('Music video') : versionLabel(v.title, t))}
      timeZone={timeZone}
    />
  )
}

/** Page d'un groupe : les chansons qui n'ont eu qu'une performance, pas de clip. */
export function PerformanceVideos({ videos, timeZone }: Props) {
  const t = useT()
  return (
    <VideoStrip
      title={t('Performance videos ({n})', { n: videos.length })}
      videos={videos}
      caption={(v) => displaySongTitle(v.title, v.groups?.name)}
      timeZone={timeZone}
    />
  )
}
