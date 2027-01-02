import type { Route } from 'next'
import Link from '@/components/ui/link'
import Image from 'next/image'
import { ArrowRight } from 'lucide-react'
import { Countdown } from '@/components/home/countdown'
import { TrackedLink } from '@/components/analytics/tracked-link'
import { isTimeTBA, shortDate } from '@/lib/events/date'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { QueueRow } from '@/components/events/queue-row'
import { faceCrop } from '@/lib/images/cloudinary'
import { artistOf } from '@/lib/events/listen'
import { displayEventTitle, displaySongTitle } from '@/lib/events/title'
import { extractYouTubeId } from '@/lib/events/youtube-id'
import type { GroupSummary } from '@/lib/groups/queries'
import type { MvEvent, UpcomingEvent } from '@/lib/events/queries'
import { cn, compactNumber } from '@/lib/utils'
import { groupHref } from '@/lib/events/href'
import { useT } from '#i18n'

const STEPS = [
  {
    title: 'Follow your groups',
    desc: 'One tap, and everything else filters itself out.',
  },
  {
    // Copie alignée sur le comportement réel : un push la veille et le jour J,
    // l'annonce vit dans le digest.
    title: 'Get a reminder in time',
    desc: 'The day before and the day of every drop, in your timezone.',
  },
  {
    // Le feed iCal ne demande ni permission navigateur ni PWA installée, et ne
    // contient que TES groupes.
    title: 'Sync it to your calendar',
    desc: 'One link puts your groups in Google or Apple Calendar, always up to date.',
  },
] as const

// Mur visuel : 11 photos + la tuile « +n » = 12, divisible par 3, 4 et 6 colonnes.
const WALL_COUNT = 11
// Aperçu du héros : on complète avec les derniers MV sous ce nombre d'events.
const PREVIEW_COUNT = 4

/**
 * Landing : promesse à gauche, PREUVE à droite (le vrai produit, avec les vraies
 * données du moment). Refonte 2026-12-23 : l'ancienne tenait dans une colonne de
 * 672 px, même sur grand écran, et ne montrait aucun aperçu dès que le
 * calendrier était vide — la trêve de fin d'année, par exemple.
 */
export function Landing({
  groups: all,
  previewEvents,
  recentMvs,
  eventsCount,
  subscriberCounts,
  timeZone,
}: {
  groups: GroupSummary[]
  previewEvents: UpcomingEvent[]
  recentMvs: readonly MvEvent[]
  eventsCount: number
  /** Popularité (max subs YouTube par groupe) — tri du mur visuel. */
  subscriberCounts?: Map<string, number>
  /** Fuseau du viewer (cookie tz pour l'anonyme, KST au tout 1er rendu). */
  timeZone: string
}) {
  const t = useT()
  // EXO-CBX est d'EXO : la compter ferait passer 600 artistes pour 690.
  const groups = all.filter(({ part_of }) => !part_of)
  return (
    <div>
      <div className="mx-auto w-full max-w-6xl space-y-12 px-4 py-8 lg:space-y-16 lg:py-14">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-14">
          <section className="space-y-6 sm:text-center lg:text-left">
            <div>
              <h1 className="font-heading text-4xl leading-[1.04] font-extrabold tracking-[-0.03em] sm:text-5xl lg:text-6xl">
                {t.rich('Never miss a{br}comeback again.', { br: <br /> })}
              </h1>
              <p className="text-muted-foreground mt-4 max-w-md text-sm leading-relaxed sm:mx-auto lg:mx-0 lg:text-base">
                {t(
                  'The personal calendar for k-pop fans. Follow your groups and see every release, concert and music show in one place.',
                )}
              </p>
            </div>
            <Cta className="sm:mx-auto lg:mx-0" />
          </section>
          <LivePreview events={previewEvents} mvs={recentMvs} timeZone={timeZone} />
        </div>

        <GroupWall groups={groups} subscriberCounts={subscriberCounts} />

        <ol className="grid grid-cols-1 gap-6 border-t pt-8 lg:grid-cols-3 lg:gap-10">
          {STEPS.map(({ title, desc }) => (
            <li key={title}>
              <p className="font-heading text-lg font-bold">{t(title)}</p>
              <p className="text-muted-foreground mt-1 text-sm leading-relaxed">{t(desc)}</p>
            </li>
          ))}
        </ol>

        <div className="space-y-4">
          <Cta className="mx-auto" />
          <p className="text-muted-foreground text-center text-xs">
            {t('Add it to your home screen from your browser — no app store needed.')}
          </p>
          <p className="text-faint text-center text-xs">
            {t('{events} events from {groups} groups and soloists, refreshed daily.', {
              events: compactNumber(eventsCount, t.locale),
              groups: groups.length,
            })}
          </p>
        </div>
      </div>
    </div>
  )
}

/** Aperçu du vrai calendrier ; les derniers MV prennent le relais s'il est creux. */
function LivePreview({
  events,
  mvs,
  timeZone,
}: {
  events: readonly UpcomingEvent[]
  mvs: readonly MvEvent[]
  timeZone: string
}) {
  const t = useT()
  const upcoming = events.slice(0, PREVIEW_COUNT)
  const next = upcoming[0]
  const fresh = mvs.slice(0, PREVIEW_COUNT - upcoming.length)

  return (
    <div className="space-y-3">
      {next && (
        <Panel>
          <PanelHeader
            label={t('Next up on KStage')}
            action={{ label: t('Full calendar'), href: '/calendar' }}
          />
          {!isTimeTBA(next) && (
            <div className="space-y-3 border-b p-3.5">
              <div>
                <p className="text-sm font-semibold">
                  {displayEventTitle(next.title, next.groups?.name, null, next.type)}
                </p>
                <p className="text-muted-foreground text-xs">
                  {next.groups && artistOf({ ...next, groups: next.groups })}
                </p>
              </div>
              <Countdown targetIso={next.start_at} variant="cells" />
            </div>
          )}
          <div className="divide-y">
            {(isTimeTBA(next) ? upcoming : upcoming.slice(1)).map((event) => (
              <QueueRow key={event.id} event={event} timeZone={timeZone} />
            ))}
          </div>
        </Panel>
      )}
      {fresh.length > 0 && (
        <Panel>
          <PanelHeader label={t('Just dropped')} action={{ label: t('All drops'), href: '/mvs' }} />
          <div className="divide-y">
            {fresh.map((mv) => (
              <DropRow key={mv.id} mv={mv} timeZone={timeZone} />
            ))}
          </div>
        </Panel>
      )}
    </div>
  )
}

function DropRow({ mv, timeZone }: { mv: MvEvent; timeZone: string }) {
  const { locale } = useT()
  const videoId = extractYouTubeId(mv.source_url)
  const thumb = videoId ? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` : mv.image_url
  return (
    <Link
      href={`/mv/${mv.slug}`}
      className="hover:bg-secondary/60 focus-visible:ring-primary/40 flex items-center gap-3 p-2.5 transition-colors outline-none focus-visible:ring-2"
    >
      <span className="bg-secondary relative aspect-video w-24 shrink-0 overflow-hidden rounded-[7px]">
        {thumb && (
          <Image src={thumb} alt="" fill unoptimized sizes="96px" className="object-cover" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm leading-snug font-semibold">
          {displaySongTitle(mv.title, mv.groups?.name)}
        </span>
        <span className="text-muted-foreground block truncate text-xs">{artistOf(mv)}</span>
      </span>
      <span className="tabular text-muted-foreground shrink-0 text-xs">
        {shortDate(mv.start_at, locale, timeZone)}
      </span>
    </Link>
  )
}

/** Les artistes les plus connus d'abord (abonnés YouTube). */
function GroupWall({
  groups,
  subscriberCounts,
}: {
  groups: GroupSummary[]
  subscriberCounts?: Map<string, number>
}) {
  const t = useT()
  const shown = groups
    .filter((g) => g.image_url)
    .sort((a, b) => (subscriberCounts?.get(b.id) ?? 0) - (subscriberCounts?.get(a.id) ?? 0))
    .slice(0, WALL_COUNT)
  if (shown.length === 0) return null
  const remaining = groups.length - shown.length

  return (
    <section className="space-y-2">
      <h2 className="label-data">{t('{n} groups & soloists', { n: groups.length })}</h2>
      <div className="grid grid-cols-3 gap-[9px] sm:grid-cols-4 lg:grid-cols-6">
        {shown.map((g) => (
          <Link
            key={g.id}
            href={groupHref(g) as Route}
            aria-label={g.name}
            className="focus-visible:ring-ring/50 group bg-secondary relative aspect-square overflow-hidden rounded-lg outline-none focus-visible:ring-2"
          >
            <Image
              src={faceCrop(g.image_url!, 400, 400)}
              alt=""
              fill
              unoptimized
              sizes="(min-width: 1024px) 180px, (min-width: 640px) 25vw, 33vw"
              className="object-cover transition-transform duration-300 group-hover:scale-105"
              aria-hidden
            />
            <span
              className="pointer-events-none absolute inset-x-0 bottom-0 px-2 pt-6 pb-1.5"
              style={{
                background:
                  'linear-gradient(180deg, transparent, color-mix(in srgb, var(--page) 78%, transparent))',
              }}
            >
              <span className="block truncate text-xs font-semibold">{g.name}</span>
            </span>
          </Link>
        ))}
        {remaining > 0 && (
          <Link
            href="/groups"
            aria-label={t('{n} more groups', { n: remaining })}
            className="bg-secondary hover:bg-hover focus-visible:ring-ring/50 flex aspect-square items-center justify-center rounded-lg border outline-none focus-visible:ring-2"
          >
            <span className="tabular text-muted-foreground text-lg font-bold">+{remaining}</span>
          </Link>
        )}
      </div>
    </section>
  )
}

/** Double CTA, rendu dans le héros ET en pied de page. */
function Cta({ className }: { className?: string }) {
  const t = useT()
  return (
    <div className={cn('w-full space-y-3 sm:max-w-sm', className)}>
      <TrackedLink
        event="landing_cta_clicked"
        eventProps={{ cta: 'pick_groups' }}
        href="/onboarding"
        className="bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-ring/50 flex h-11 w-full items-center justify-center gap-1.5 rounded-lg text-sm font-bold transition-colors outline-none focus-visible:ring-2"
      >
        {t('Pick your groups')}
      </TrackedLink>
      <TrackedLink
        event="landing_cta_clicked"
        eventProps={{ cta: 'browse_calendar' }}
        href="/calendar"
        className="text-muted-foreground hover:text-foreground flex items-center justify-center gap-1 text-xs font-semibold transition-colors"
      >
        {t('Browse the calendar first')}
        <ArrowRight className="size-3.5" aria-hidden />
      </TrackedLink>
    </div>
  )
}
