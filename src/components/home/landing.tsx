import type { Route } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, BellRing, CalendarPlus, HeartIcon } from 'lucide-react'
import { Countdown } from '@/components/home/countdown'
import { TrackedLink } from '@/components/analytics/tracked-link'
import { isTimeTBA, shortDate } from '@/lib/events/date'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { QueueRow } from '@/components/events/queue-row'
import { faceCrop } from '@/lib/images/cloudinary'
import { displayEventTitle, displaySongTitle } from '@/lib/events/title'
import { extractYouTubeId } from '@/lib/events/youtube-id'
import type { GroupSummary } from '@/lib/groups/queries'
import type { MvEvent, UpcomingEvent } from '@/lib/events/queries'
import type { SourcesStatus } from '@/lib/sources/queries'
import { cn, compactNumber } from '@/lib/utils'
import { groupHref } from '@/lib/events/href'

const STEPS = [
  {
    icon: HeartIcon,
    title: 'Follow your groups',
    desc: 'One tap — everything else filters itself out.',
  },
  {
    icon: BellRing,
    title: 'Get pinged at the right time',
    // Copie alignée sur le comportement réel : le push announced a été coupé
    // (Phase 1 Lot 4) — J-1 + jour J, l'annonce vit dans le digest.
    desc: 'Day before and day of every drop — in your timezone.',
  },
  {
    icon: CalendarPlus,
    // L'étape 3 promettait « The Letterboxd of k-pop: score it, discuss it » —
    // avec 2 notes et 6 commentaires en base, une promesse que le produit ne
    // tient pas encore. Le feed iCal, lui, est livré et ne demande aucune
    // permission navigateur ni PWA installée. (D'autres sites en ont un depuis
    // 2026 ; ce qui reste propre à KStage : il ne contient que TES groupes.)
    title: 'Sync it to your calendar',
    desc: 'One URL — your groups land in Google or Apple Calendar, always up to date.',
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
  groups,
  previewEvents,
  recentMvs,
  eventsCount,
  sourcesStatus,
  subscriberCounts,
  timeZone,
}: {
  groups: GroupSummary[]
  previewEvents: UpcomingEvent[]
  recentMvs: readonly MvEvent[]
  eventsCount: number
  sourcesStatus: SourcesStatus | null
  /** Popularité (max subs YouTube par groupe) — tri du mur visuel. */
  subscriberCounts?: Map<string, number>
  /** Fuseau du viewer (cookie tz pour l'anonyme, KST au tout 1er rendu). */
  timeZone: string
}) {
  return (
    <div className="relative overflow-hidden">
      {/* Halo pleine largeur : borné à la colonne, il se coupait net. */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[640px]"
        aria-hidden
        style={{
          background:
            'radial-gradient(720px 420px at 82% -8%, color-mix(in srgb, var(--primary) 20%, transparent), transparent 68%), radial-gradient(520px 340px at 4% 6%, color-mix(in srgb, var(--teal) 9%, transparent), transparent 64%)',
        }}
      />
      <div className="relative mx-auto w-full max-w-6xl space-y-12 px-4 py-8 lg:space-y-16 lg:py-14">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-14">
          <section className="space-y-6 sm:text-center lg:text-left">
            <div>
              <p className="flex items-center gap-2 sm:justify-center lg:justify-start">
                <span
                  className="bg-teal animate-upcoming-pulse size-[6px] rounded-full"
                  aria-hidden
                />
                <span className="label-data-inline text-teal text-[9px] tracking-[0.2em]">
                  {compactNumber(eventsCount)}+ events tracked live
                </span>
              </p>
              <h1 className="font-heading mt-3 text-[32px] leading-[1.06] font-extrabold tracking-[-0.028em] sm:text-5xl lg:text-6xl">
                Never miss a<br />
                comeback <span className="text-primary font-serif font-normal italic">again.</span>
              </h1>
              <p className="text-muted-foreground mt-4 max-w-md text-sm leading-relaxed sm:mx-auto lg:mx-0 lg:text-base">
                The personal calendar for k-pop fans. Follow your groups and get notified the moment
                something drops — wherever you are.
              </p>
            </div>
            <Cta className="sm:mx-auto lg:mx-0" />
          </section>
          <LivePreview events={previewEvents} mvs={recentMvs} timeZone={timeZone} />
        </div>

        <GroupWall groups={groups} subscriberCounts={subscriberCounts} />

        <section className="grid gap-4 lg:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, desc }, i) => (
            <div key={title} className="flex items-center gap-3 lg:rounded-lg lg:border lg:p-4">
              <span className="bg-primary/14 text-primary tabular flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{title}</p>
                <p className="text-muted-foreground text-xs">{desc}</p>
              </div>
              <Icon className="text-rose size-4 shrink-0" aria-hidden />
            </div>
          ))}
        </section>

        <div className="space-y-4">
          <Cta className="mx-auto" />
          <p className="text-muted-foreground text-center text-xs">
            Add it to your home screen from your browser — no app store needed.
          </p>
          <p className="tabular text-faint text-center text-[9px] font-semibold tracking-[0.18em] uppercase">
            {compactNumber(eventsCount)} events · {groups.length} groups
            {sourcesStatus ? ` · ${sourcesStatus.count} sources` : ''} · daily refresh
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
  const upcoming = events.slice(0, PREVIEW_COUNT)
  const next = upcoming[0]
  const fresh = mvs.slice(0, PREVIEW_COUNT - upcoming.length)

  return (
    <div className="space-y-3">
      {next && (
        <Panel>
          <PanelHeader
            label="Next up on KStage"
            action={{ label: 'Full calendar', href: '/calendar' }}
          />
          {!isTimeTBA(next) && (
            <div className="space-y-3 border-b p-3.5">
              <div>
                <p className="text-sm font-semibold">
                  {displayEventTitle(next.title, next.groups?.name, null, next.type)}
                </p>
                <p className="text-muted-foreground text-xs">{next.groups?.name}</p>
              </div>
              <Countdown targetIso={next.start_at} variant="cells" />
            </div>
          )}
          <div className="divide-y">
            {(isTimeTBA(next) ? upcoming : upcoming.slice(1)).map((event) => (
              <QueueRow key={event.id} event={event} timeZone={timeZone} showThumb />
            ))}
          </div>
        </Panel>
      )}
      {fresh.length > 0 && (
        <Panel>
          <PanelHeader label="Just dropped" action={{ label: 'All drops', href: '/mvs' }} />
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
        <span className="text-muted-foreground block truncate text-xs">{mv.groups?.name}</span>
      </span>
      <span className="tabular text-muted-foreground shrink-0 text-xs">
        {shortDate(mv.start_at, timeZone)}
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
  const shown = groups
    .filter((g) => g.image_url)
    .sort((a, b) => (subscriberCounts?.get(b.id) ?? 0) - (subscriberCounts?.get(a.id) ?? 0))
    .slice(0, WALL_COUNT)
  if (shown.length === 0) return null
  const remaining = groups.length - shown.length

  return (
    <section className="space-y-2">
      <h2 className="label-data">{groups.length} groups &amp; soloists</h2>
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
            aria-label={`${remaining} more groups`}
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
  return (
    <div className={cn('w-full space-y-3 sm:max-w-sm', className)}>
      <TrackedLink
        event="landing_cta_clicked"
        eventProps={{ cta: 'signup' }}
        href="/signup"
        className="bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-ring/50 flex h-11 w-full items-center justify-center gap-1.5 rounded-lg text-sm font-bold shadow-[0_8px_20px_rgba(125,122,255,.3)] transition-colors outline-none focus-visible:ring-2"
      >
        Create your calendar — free
        <ArrowRight className="size-4" aria-hidden />
      </TrackedLink>
      <TrackedLink
        event="landing_cta_clicked"
        eventProps={{ cta: 'browse_calendar' }}
        href="/calendar"
        className="text-muted-foreground hover:text-foreground flex items-center justify-center gap-1 text-xs font-semibold transition-colors"
      >
        Browse the calendar first
        <ArrowRight className="text-primary size-3.5" aria-hidden />
      </TrackedLink>
    </div>
  )
}
