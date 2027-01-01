import { Fragment } from 'react'
import type { Route } from 'next'
import { CalendarPlus, Play } from 'lucide-react'
import { comebackImage } from '@/components/events/comeback-poster'
import { ListenLink } from '@/components/events/listen-link'
import { Poster, videoPosterImage } from '@/components/events/poster'
import { SourceLink } from '@/components/events/source-link'
import { FollowButton } from '@/components/follow-button'
import { Countdown } from '@/components/home/countdown'
import Link from '@/components/ui/link'
import type { ComebackStory, Release } from '@/lib/comebacks/queries'
import { KIND_LABELS } from '@/lib/discs/kinds'
import {
  dateAndTime,
  dayMonthYear,
  eventDDay,
  eventZone,
  isEventToday,
  isTimeTBA,
} from '@/lib/events/date'
import { isDebut } from '@/lib/events/hero'
import { groupHref } from '@/lib/events/href'
import { artistOf, nameInLineup } from '@/lib/events/listen'
import { displayEventTitle } from '@/lib/events/title'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

const action =
  'bg-foreground text-page focus-visible:ring-ring/60 inline-flex min-h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold outline-none hover:opacity-90 focus-visible:ring-2'

/** En tête de la page : ce que c'est, quand, et la première chose à regarder. */
export function ComebackHero({
  release,
  story,
  isOut,
  timeZone,
  isFollowing,
}: {
  release: Release
  story: ComebackStory
  isOut: boolean
  timeZone: string
  isFollowing: boolean
}) {
  const t = useT()
  const { groups: group } = release
  const title = displayEventTitle(release.title, group.name, null, 'release')
  const singers = [release, ...story.partners]
  const [soloist, ...otherSoloists] = story.soloists
  const isAlone = soloist !== undefined && otherSoloists.length === 0
  const ownHref = isAlone ? `/artists/${soloist.slug}` : null
  const clip = story.clips[0]
  const watchUrl = story.wikiClip && `https://www.youtube.com/watch?v=${story.wikiClip.id}`
  const teaser = story.teasers.at(-1)
  // Avant la sortie, son teaser : le clip, s'il y en a un, est celui d'un extrait déjà paru.
  const images = [
    videoPosterImage(clip?.source_url ?? watchUrl),
    teaser ? videoPosterImage(`https://www.youtube.com/watch?v=${teaser.id}`) : null,
  ]
  if (!isOut) images.reverse()
  const timeUnknown = isTimeTBA(release)
  const isClock = !isOut && isEventToday(release, timeZone) && !timeUnknown
  const date = dayMonthYear(release.start_at, t.locale, eventZone(release, timeZone))
  const kinds = [
    isDebut(release.start_at, group.debut_date) && t('Debut'),
    story.notes && t(KIND_LABELS[story.notes.kind]),
  ].filter(Boolean)

  return (
    <Poster
      // Ni clip ni teaser : le membre qui sort ce disque seul, sinon l'artiste.
      image={
        images.find(Boolean) ??
        (isAlone && soloist.photo_url ? { src: soloist.photo_url } : comebackImage(release, null))
      }
      priority
      colorHex={group.color_hex}
      size="feature"
    >
      <p className="text-sm font-semibold">
        {singers.map((singer, i) => (
          <Fragment key={singer.id}>
            {i > 0 && ', '}
            <Link
              href={((i === 0 && ownHref) || groupHref(singer.groups)) as Route}
              className="underline-offset-4 hover:underline"
            >
              {singers.length > 1 ? nameInLineup(singer) : artistOf(release)}
            </Link>
          </Fragment>
        ))}
        {kinds.length > 0 && ` · ${kinds.join(' · ')}`}
      </p>
      {!isOut && (
        <p
          className={cn(
            'font-heading tabular leading-[0.8] font-extrabold tracking-[-0.06em]',
            isClock ? 'text-[clamp(44px,14vw,96px)]' : 'text-[clamp(56px,18vw,104px)]',
          )}
        >
          {isClock ? (
            <Countdown targetIso={release.start_at} variant="clock" />
          ) : (
            eventDDay(release, timeZone, t)
          )}
        </p>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-1">
        <div className="min-w-0 space-y-1.5">
          <h1
            className={cn(
              'font-heading font-extrabold tracking-[-0.03em] text-balance',
              isOut ? 'text-[clamp(32px,9vw,56px)] leading-[0.98]' : 'text-[28px] leading-[1.05]',
            )}
          >
            {title}
          </h1>
          <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-sm">
            <span>
              {isOut
                ? t('Out {date}', { date })
                : timeUnknown
                  ? date
                  : dateAndTime(release.start_at, date, timeZone, t)}
            </span>
            <SourceLink url={release.source_url} className="tap-target" />
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {clip?.slug && (
            <Link href={`/mv/${clip.slug}` as Route} className={action}>
              <Play className="size-3 fill-current" aria-hidden />
              {t('Watch the MV')}
            </Link>
          )}
          {watchUrl && (
            <a href={watchUrl} target="_blank" rel="noopener noreferrer" className={action}>
              <Play className="size-3 fill-current" aria-hidden />
              {t('Watch the MV')}
            </a>
          )}
          {story.listen && (
            <>
              <ListenLink href={story.listen.appleMusic} service="Apple Music" title={title} />
              <ListenLink href={story.listen.spotify} service="Spotify" title={title} />
            </>
          )}
          {!isOut && (
            <a
              href={`/comeback/${release.slug}/calendar.ics`}
              className="border-foreground/40 hover:border-foreground focus-visible:ring-ring/60 inline-flex min-h-9 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold outline-none focus-visible:ring-2"
            >
              <CalendarPlus className="size-3.5" aria-hidden />
              {t('Add to calendar')}
            </a>
          )}
          <FollowButton groupId={release.group_id} initialFollowing={isFollowing} pill />
        </div>
      </div>
    </Poster>
  )
}
