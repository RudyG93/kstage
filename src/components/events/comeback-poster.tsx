import type { Route } from 'next'
import { Play } from 'lucide-react'
import { FollowButton } from '@/components/follow-button'
import { LocalTime } from '@/components/local-time'
import { Countdown } from '@/components/home/countdown'
import Link from '@/components/ui/link'
import { eventDDay, eventZone, isEventToday, isTimeTBA, kstTime24h } from '@/lib/events/date'
import { isDebut } from '@/lib/events/hero'
import { eventHref, groupHref } from '@/lib/events/href'
import { artistOf } from '@/lib/events/listen'
import { displayEventTitle } from '@/lib/events/title'
import type { UpcomingEvent } from '@/lib/events/queries'
import { cn } from '@/lib/utils'
import { Poster, videoPosterImage, type PosterImage } from './poster'
import { useT } from '#i18n'
import { INTL_LOCALES } from '@/lib/i18n/config'
import { dateFormat } from '@/lib/i18n/formats'

/** Le teaser d'abord : c'est l'image de CETTE sortie. */
export function comebackImage(
  event: Pick<UpcomingEvent, 'teaser_url' | 'source_url'> & {
    groups: Pick<
      NonNullable<UpcomingEvent['groups']>,
      'banner_url' | 'image_landscape' | 'image_url'
    > | null
  },
  latestMvUrl: string | null | undefined,
): PosterImage | null {
  const video = videoPosterImage(event.teaser_url ?? event.source_url)
  if (video) return video
  if (event.groups?.banner_url) return { src: event.groups.banner_url }
  const latest = videoPosterImage(latestMvUrl)
  if (latest) return latest
  const photo = event.groups?.image_landscape ?? event.groups?.image_url
  return photo ? { src: photo } : null
}

/**
 * Le prochain comeback, en affiche. Le compte à rebours du fandom (« D-18 ») est
 * le personnage principal ; le jour même, il devient une horloge.
 */
export function ComebackPoster({
  event,
  latestMvUrl,
  timeZone,
  size,
  isFollowing,
}: {
  event: UpcomingEvent
  /** Dernier clip du groupe, image de secours quand il n'y a pas de teaser. */
  latestMvUrl?: string | null
  timeZone: string
  size: 'hero' | 'feature'
  /** `undefined` : pas de bouton (la page du groupe a déjà le sien). */
  isFollowing?: boolean
}) {
  const t = useT()
  const group = event.groups
  const timeUnknown = isTimeTBA(event)
  const isClock = isEventToday(event, timeZone) && !timeUnknown
  const teaser = event.teaser_url
  const title = displayEventTitle(event.title, group?.name, null, event.type)
  const page = event.slug ? (eventHref(event) as Route) : null
  // La date nomme le même jour que le D-day : cf. eventZone.
  const date = dateFormat(INTL_LOCALES[t.locale], {
    timeZone: eventZone(event, timeZone),
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(new Date(event.start_at))

  return (
    <Poster
      image={comebackImage(event, latestMvUrl)}
      colorHex={group?.color_hex ?? null}
      size={size}
    >
      <p className="text-sm font-semibold">
        {t(isDebut(event.start_at, group?.debut_date) ? 'Debut' : 'Next comeback')}
        {size === 'hero' && group && (
          <>
            {' · '}
            <Link href={groupHref(group) as Route} className="underline-offset-4 hover:underline">
              {artistOf({ ...event, groups: group })}
            </Link>
          </>
        )}
      </p>
      <p
        className={cn(
          'font-heading tabular font-extrabold tracking-[-0.06em]',
          size === 'hero' ? 'text-[clamp(72px,25vw,176px)]' : 'text-[clamp(56px,18vw,104px)]',
          // « 13:42:08 » est deux fois plus long que « D-18 ».
          isClock && 'text-[clamp(44px,16vw,120px)]',
          'leading-[0.8]',
        )}
      >
        {isClock ? (
          <Countdown targetIso={event.start_at} variant="clock" />
        ) : (
          eventDDay(event, timeZone, t)
        )}
      </p>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-1">
        <div className="min-w-0 space-y-1">
          <h2
            className={cn(
              'font-heading font-extrabold tracking-[-0.02em] text-balance',
              size === 'hero' ? 'text-[28px] md:text-[40px]' : 'text-2xl',
              'leading-[1.05]',
            )}
          >
            {page ? (
              <Link href={page} className="underline-offset-4 hover:underline">
                {title}
              </Link>
            ) : (
              title
            )}
          </h2>
          <p className="text-muted-foreground text-sm">
            {timeUnknown
              ? date
              : t.rich('{date}, {time} your time ({kst} KST)', {
                  date,
                  time: <LocalTime iso={event.start_at} withZone={false} fallback="—" />,
                  kst: kstTime24h(event.start_at),
                })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {teaser && (
            <a
              href={teaser}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-foreground text-page focus-visible:ring-ring/60 inline-flex min-h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold outline-none hover:opacity-90 focus-visible:ring-2"
            >
              <Play className="size-3 fill-current" aria-hidden />
              {t('Watch teaser')}
            </a>
          )}
          {page && (
            <Link
              href={page}
              className="border-foreground/40 hover:border-foreground focus-visible:ring-ring/60 inline-flex min-h-9 items-center rounded-full border px-4 text-xs font-semibold outline-none focus-visible:ring-2"
            >
              {t('See everything')}
            </Link>
          )}
          {isFollowing !== undefined && event.group_id && (
            <FollowButton groupId={event.group_id} initialFollowing={isFollowing} pill />
          )}
        </div>
      </div>
    </Poster>
  )
}
