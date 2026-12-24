import Image from 'next/image'
import Link from '@/components/ui/link'
import { Play } from 'lucide-react'
import { shortDate } from '@/lib/events/date'
import { extractYouTubeId } from '@/lib/events/youtube-id'
import type { MvEvent } from '@/lib/events/queries'
import { useT } from '#i18n'

/** Une rangée de vidéos secondaires, qu'on fait défiler de côté. */
export function VideoStrip({
  title,
  videos,
  caption,
  timeZone,
}: {
  title: string
  videos: readonly MvEvent[]
  caption: (video: MvEvent) => string
  timeZone: string
}) {
  const { locale } = useT()
  if (videos.length === 0) return null
  return (
    <section className="space-y-2">
      <h2 className="label-data">{title}</h2>
      <ul className="flex scrollbar-thin gap-[9px] overflow-x-auto pb-2">
        {videos.map((v) => {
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
                  {caption(v)}
                </span>
                <span className="text-muted-foreground block text-[11px]">
                  {shortDate(v.start_at, locale, timeZone)}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
