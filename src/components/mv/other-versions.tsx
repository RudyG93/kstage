import Image from 'next/image'
import Link from '@/components/ui/link'
import { Play } from 'lucide-react'
import { shortDate } from '@/lib/events/date'
import { extractYouTubeId } from '@/lib/events/youtube-id'
import type { MvEvent } from '@/lib/events/queries'
import { versionLabel } from '@/lib/scrapers/song-key'
import { useT } from '#i18n'

/**
 * Remix, performance, version japonaise : les autres vidéos de la chanson. Elles
 * ne vivent qu'ici — dans une grille, elles passaient pour des doublons.
 */
export function OtherVersions({
  versions,
  timeZone,
}: {
  versions: readonly MvEvent[]
  timeZone: string
}) {
  const t = useT()
  if (versions.length === 0) return null
  return (
    <section className="space-y-2">
      <h2 className="label-data">{t('Other versions ({n})', { n: versions.length })}</h2>
      <ul className="flex scrollbar-thin gap-[9px] overflow-x-auto pb-2">
        {versions.map((v) => {
          const videoId = extractYouTubeId(v.source_url)
          return (
            <li key={v.id} className="w-36 shrink-0">
              <Link
                href={`/mv/${v.slug}`}
                className="group focus-visible:ring-primary/40 block rounded-[7px] outline-none focus-visible:ring-2"
              >
                <span className="bg-muted relative block aspect-video overflow-hidden rounded-[7px]">
                  {videoId && (
                    <Image
                      src={`https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`}
                      alt=""
                      fill
                      unoptimized
                      sizes="144px"
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  )}
                  <Play
                    className="absolute inset-0 m-auto size-5 fill-white text-white opacity-80 drop-shadow-lg"
                    strokeWidth={1}
                    aria-hidden
                  />
                </span>
                <span className="mt-1.5 line-clamp-2 block text-xs leading-snug font-semibold">
                  {v.mv_kind === 'main' ? t('Music video') : versionLabel(v.title)}
                </span>
                <span className="text-muted-foreground block text-[11px]">
                  {shortDate(v.start_at, t.locale, timeZone)}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
