'use client'

import { useState } from 'react'
import Image from 'next/image'
import { Play } from 'lucide-react'
import { YouTubePlayer } from '@/components/mv/youtube-embed'
import type { ShownVideo } from '@/lib/comebacks/story'
import { shortDate } from '@/lib/events/date'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

/** Une rangée de vidéos qui se jouent sur place, une à la fois. */
export function VideoShelf({ title, videos }: { title: string; videos: readonly ShownVideo[] }) {
  const t = useT()
  const [playing, setPlaying] = useState<ShownVideo | null>(null)
  if (videos.length === 0) return null
  return (
    <section className="space-y-2">
      <h2 className="label-data">{title}</h2>
      {playing && <YouTubePlayer key={playing.id} videoId={playing.id} title={playing.label} />}
      <ul className="flex scrollbar-thin gap-[9px] overflow-x-auto pb-2">
        {videos.map((video) => {
          const isPlaying = playing?.id === video.id
          const day = video.day && shortDate(`${video.day}T00:00:00Z`, t.locale, 'UTC')
          return (
            <li key={video.id} className="w-36 shrink-0">
              <button
                type="button"
                onClick={() => setPlaying(video)}
                aria-pressed={isPlaying}
                aria-label={[t('Play {title}', { title: video.label }), day]
                  .filter(Boolean)
                  .join(' ')}
                className="group focus-visible:ring-primary/40 block w-full cursor-pointer rounded-[7px] text-left outline-none focus-visible:ring-2"
              >
                <span
                  className={cn(
                    'bg-muted relative block aspect-video overflow-hidden rounded-[7px]',
                    isPlaying && 'ring-foreground ring-2 ring-inset',
                  )}
                >
                  <Image
                    src={`https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`}
                    alt=""
                    fill
                    unoptimized
                    sizes="144px"
                    className={cn('object-cover', isPlaying && 'opacity-50')}
                  />
                  <Play
                    className="absolute inset-0 m-auto size-5 fill-white text-white opacity-80 drop-shadow-lg"
                    strokeWidth={1}
                    aria-hidden
                  />
                </span>
                <span className="mt-1.5 line-clamp-2 block text-xs leading-snug font-semibold">
                  {video.label}
                </span>
                {day && <span className="text-muted-foreground block text-[11px]">{day}</span>}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
