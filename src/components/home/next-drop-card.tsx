import Image from 'next/image'
import type { Route } from 'next'
import Link from 'next/link'
import { Countdown } from './countdown'
import { HeroBackdrop } from './hero-backdrop'
import { NotifyCta } from './notify-cta'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { displayEventTitle } from '@/lib/events/title'
import { episodeHref, eventHref, isExternalHref } from '@/lib/events/href'
import { eventDDay, eventZone, kstTime24h, localDayKey, isTimeTBA } from '@/lib/events/date'
import { EVENT_TYPE_LABELS } from '@/lib/events/labels'
import { lineupLabel, type GroupedUpcomingEvent } from '@/lib/events/grouping'
import { LocalTime } from '@/components/local-time'

// Hero « NEXT UP » : photo du groupe en fond (banner/landscape) + scrim de
// marque pour la lisibilité, border-left primary, tags GROUP + D-day,
// countdown 4 cellules, CTA notify.
export function NextDropCard({
  event,
  isFollowing = false,
  isAuthed = false,
  latestMvImage = null,
  latestMvFallback = null,
  timeZone,
}: {
  event: GroupedUpcomingEvent | null
  isFollowing?: boolean
  isAuthed?: boolean
  // Fuseau du viewer — requis (cf. QueueRow : plus de défaut KST silencieux).
  timeZone: string
  // Thumbnail maxres du dernier MV du groupe : le visuel le plus FRAIS
  // disponible (les fanarts TheAudioDB datent — aespa servait un backdrop 2021).
  latestMvImage?: string | null
  // Variante hqdefault du même MV (toujours servie) — repli si la maxres 404.
  latestMvFallback?: string | null
}) {
  if (!event) return null
  const group = event.groups
  // Épisode groupé (music show multi-groupes) : la ligne méta liste le lineup
  // et le titre pointe le jour du calendrier (cf. QueueRow, même règle).
  const lineup = event.lineup && event.lineup.length >= 2 ? event.lineup : null
  const title = displayEventTitle(event.title, lineup ? undefined : group?.name, null, event.type)
  const dayKey = lineup ? localDayKey(event.start_at, timeZone) : null
  // Épisode groupé → page épisode (Lot N), repli jour du calendrier.
  const href = dayKey
    ? (episodeHref(event) ?? `/calendar?month=${dayKey.slice(0, 7)}&day=${dayKey}`)
    : eventHref(event)
  const external = isExternalHref(href)
  const hex = group?.color_hex ?? 'var(--primary)'
  // Fond : banner admin > thumbnail du dernier MV (ère en cours) > landscape ;
  // repli gradient de marque seul quand rien n'existe.
  const bgImage = group?.banner_url ?? latestMvImage ?? group?.image_landscape ?? null
  // Scrim : opaque côté texte → transparent côté image, teinté par la marque.
  const gradient = bgImage
    ? `linear-gradient(100deg, var(--card) 0%, color-mix(in srgb, var(--card) 82%, ${group?.color_hex ?? 'transparent'}) 42%, color-mix(in srgb, var(--card) 30%, transparent) 78%, transparent 100%)`
    : group?.color_hex
      ? `linear-gradient(115deg, ${hex}47 0%, ${hex}1a 55%, transparent 75%)`
      : `linear-gradient(115deg, color-mix(in srgb, var(--primary) 28%, transparent), transparent 75%)`
  // La date et le D-day doivent nommer le MÊME jour : la date était figée en
  // KST pendant que le D-day suivait le viewer, et les deux se contredisaient
  // sur la même ligne pour tout event à minuit KST (416 MV/releases + les 47
  // « Time TBA »). eventDayKey arbitre : date pure → KST, instant → viewer.
  const dayZone = eventZone(event, timeZone)
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: dayZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(event.start_at))

  return (
    <Panel className="animate-in fade-in slide-in-from-bottom-2 duration-500">
      <PanelHeader label="Next up — your groups" action={{ label: 'All', href: '/calendar' }} />
      <div className="border-primary relative overflow-hidden border-l-[3px]">
        {bgImage && (
          // Client : la maxres d'un MV peut 404 → repli hqdefault, sinon rien.
          <HeroBackdrop
            src={bgImage}
            fallbackSrc={bgImage === latestMvImage ? latestMvFallback : null}
          />
        )}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: gradient }}
          aria-hidden
        />
        <div className="relative space-y-3 p-3.5">
          <div className="flex items-start gap-3">
            {group?.image_url ? (
              <Image
                src={group.image_url}
                alt={group.name}
                width={62}
                height={62}
                className="size-[62px] shrink-0 rounded-lg object-cover"
              />
            ) : (
              <div
                className="bg-hover text-muted-foreground flex size-[62px] shrink-0 items-center justify-center rounded-lg text-xl font-bold"
                aria-hidden
              >
                {group?.name?.[0] ?? '?'}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="label-data-inline bg-page/50 rounded-[4px] px-1.5 py-0.5 text-[11px] backdrop-blur-sm">
                  {EVENT_TYPE_LABELS[event.type]}
                </span>
                <span className="label-data-inline bg-page/50 text-primary rounded-[4px] px-1.5 py-0.5 text-[11px] backdrop-blur-sm">
                  {eventDDay(event, timeZone)}
                </span>
              </div>
              <h2 className="font-heading mt-1.5 text-xl leading-tight font-extrabold tracking-[-0.02em] text-balance">
                <Link
                  href={href as Route}
                  {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  className="hover:text-primary focus-visible:ring-primary/40 rounded transition-colors outline-none focus-visible:ring-2"
                >
                  {title}
                </Link>
              </h2>
              <p className="text-muted-foreground mt-0.5 text-[11px] font-medium">
                {lineup ? (
                  <span>{lineupLabel(lineup.map((e) => e.groups?.name ?? '?'))} · </span>
                ) : (
                  group?.name && <span>{group.name} · </span>
                )}
                {/* Heure locale en avant (R5), KST en référence derrière ;
                    tentative à minuit KST = heure inconnue → « Time TBA ». */}
                {dateLabel} ·{' '}
                {isTimeTBA(event) ? (
                  'Time TBA'
                ) : (
                  <>
                    <LocalTime iso={event.start_at} withZone={false} fallback="—" /> local ·{' '}
                    {kstTime24h(event.start_at)} KST
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            {!isTimeTBA(event) && <Countdown targetIso={event.start_at} variant="cells" />}
            {event.group_id && (
              <NotifyCta
                groupId={event.group_id}
                initialFollowing={isFollowing}
                isAuthed={isAuthed}
              />
            )}
          </div>
        </div>
      </div>
    </Panel>
  )
}
