import Image from 'next/image'
import { Cake } from 'lucide-react'
import { GroupThumb } from '@/components/events/group-thumb'
import type { GroupedUpcomingEvent } from '@/lib/events/grouping'
import { isSyntheticSlot } from '@/lib/events/show-slots'
import { SHOW_ICON_BY_TITLE } from '@/lib/scrapers/music-shows/types'

/**
 * Vignette 40 px d'un event : le visage du membre et un gâteau pour un
 * anniversaire, le logo de l'émission pour un épisode, le groupe sinon.
 */
export function EventThumb({ event }: { event: GroupedUpcomingEvent }) {
  if (event.type === 'anniversary') {
    return (
      <span className="relative shrink-0">
        <GroupThumb
          name={event.title}
          imageUrl={event.photo_url ?? event.groups?.image_url ?? null}
        />
        <span
          className="bg-card border-border absolute -right-1 -bottom-1 flex size-[18px] items-center justify-center rounded-full border"
          aria-hidden
        >
          <Cake className="text-amber size-2.5" />
        </span>
      </span>
    )
  }

  const isEpisode =
    (event.type === 'music_show' && (event.lineup?.length ?? 0) >= 2) || isSyntheticSlot(event)
  if (!isEpisode) {
    return (
      <GroupThumb name={event.groups?.name ?? '?'} imageUrl={event.groups?.image_url ?? null} />
    )
  }
  const icon = SHOW_ICON_BY_TITLE[event.title]
  if (!icon) return <GroupThumb name={event.title} imageUrl={null} />
  return (
    <Image
      src={icon}
      alt=""
      width={40}
      height={40}
      unoptimized
      className="size-10 shrink-0 rounded-[7px] object-cover"
      aria-hidden
    />
  )
}
