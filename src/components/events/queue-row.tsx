import type { Route } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { ExternalLink } from 'lucide-react'
import { GroupThumb } from '@/components/events/group-thumb'
import { Countdown } from '@/components/home/countdown'
import { dayRange, eventDDay, eventDayKey, kstTime24h, isTimeTBA } from '@/lib/events/date'
import { EVENT_TYPE_COLORS, EVENT_TYPE_LABELS, eventTypeTint } from '@/lib/events/labels'
import { displayEventTitle } from '@/lib/events/title'
import { episodeHref, eventHref, isExternalHref } from '@/lib/events/href'
import { lineupLabel, type GroupedUpcomingEvent } from '@/lib/events/grouping'
import { isSyntheticSlot } from '@/lib/events/show-slots'
import { SHOW_ICON_BY_TITLE } from '@/lib/scrapers/music-shows/types'
import { LocalTime } from '@/components/local-time'
import { cn } from '@/lib/utils'

// Ligne dense de queue (Data Desk §7.1.4) : colonne D-day, tag type, titre + sous-titre, heure KST. Partagée par home, calendar,
// fiche groupe et search. Hauteur de contenu 40px + padding → hit ≥44px.
export function QueueRow({
  event,
  timeZone,
  showThumb = false,
  withCountdown = false,
  lineupDisplay = 'truncate',
}: {
  event: GroupedUpcomingEvent
  // Fuseau du viewer — REQUIS : un défaut KST silencieux a déjà produit des
  // D-day KST à côté d'une grille en fuseau viewer (bug du 2026-07-17).
  timeZone: string
  showThumb?: boolean
  // Countdown inline « in 07:22:14 » (teal) pour les events du soir (§7.2).
  withCountdown?: boolean
  // 'full' : lineup complet multi-ligne (liste de jour du calendrier = la
  // fiche épisode de facto) ; 'truncate' : « A, B, C & N more » (home, search).
  lineupDisplay?: 'truncate' | 'full'
}) {
  const color = EVENT_TYPE_COLORS[event.type]
  const group = event.groups
  // Épisode groupé (music show multi-groupes, cf. groupMusicShowEpisodes) :
  // le seul « lieu » commun au lineup est le jour dans le calendrier — jamais
  // la page d'un groupe arbitraire.
  const lineup = event.lineup && event.lineup.length >= 2 ? event.lineup : null
  // Slot synthétique (show-slots.ts) : pas de groupe → son « lieu » est le
  // jour dans le calendrier, comme un épisode groupé.
  const slot = isSyntheticSlot(event)
  const dayKey = lineup || slot ? eventDayKey(event, timeZone) : null
  // Épisode groupé réel → page épisode (Lot N 2026-07-17) ; slot synthétique
  // « Lineup TBA » → jour du calendrier (pas de page tant que rien n'est connu).
  const calendarHref = dayKey ? `/calendar?month=${dayKey.slice(0, 7)}&day=${dayKey}` : null
  const href = slot
    ? (calendarHref ?? eventHref(event))
    : lineup
      ? (episodeHref(event) ?? calendarHref ?? eventHref(event))
      : eventHref(event)
  const external = isExternalHref(href)
  const dday = eventDDay(event, timeZone)
  // Dates pures : aucune heure à afficher (le « 00:00 KST » de l'ancrage
  // technique n'est pas une heure d'événement).
  const isConcert = event.type === 'concert'
  const allDay = event.type === 'anniversary' || isConcert
  const names = lineup?.map((e) => e.groups?.name ?? '?')
  const detail = names
    ? lineupDisplay === 'full'
      ? names.join(', ')
      : lineupLabel(names)
    : slot
      ? 'Lineup TBA'
      : group?.name

  return (
    <Link
      href={href as Route}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className="hover:bg-secondary/60 focus-visible:ring-primary/40 flex min-h-[44px] items-center gap-2.5 px-3 py-2 transition-colors outline-none focus-visible:ring-2"
    >
      <span className="tabular w-[38px] shrink-0 text-xs font-bold" style={{ color }}>
        {dday}
      </span>
      {showThumb &&
        ((lineup || slot) && SHOW_ICON_BY_TITLE[event.title] ? (
          // Épisode/slot de music show : avatar de la chaîne officielle du
          // diffuseur (R5) — plus parlant que l'initiale.
          <Image
            src={SHOW_ICON_BY_TITLE[event.title]}
            alt=""
            width={40}
            height={40}
            unoptimized
            className="size-10 shrink-0 rounded-[7px] object-cover"
            aria-hidden
          />
        ) : lineup || slot ? (
          <GroupThumb name={event.title} imageUrl={null} />
        ) : (
          <GroupThumb name={group?.name ?? '?'} imageUrl={group?.image_url ?? null} />
        ))}
      <span
        className="label-data-inline hidden shrink-0 rounded-sm px-1.5 py-1 text-[11px] sm:block"
        style={{ color, backgroundColor: eventTypeTint(color) }}
      >
        {EVENT_TYPE_LABELS[event.type]}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold">
          {displayEventTitle(
            event.title,
            lineup ? undefined : group?.name,
            event.episode_number,
            event.type,
          )}
        </span>
        <span
          className={cn(
            'text-muted-foreground block text-[11px]',
            lineupDisplay === 'full' ? 'leading-relaxed' : 'truncate',
          )}
        >
          {/* Sur téléphone, l'étiquette de type prenait la place du titre. */}
          <span className="font-medium sm:hidden" style={{ color }}>
            {EVENT_TYPE_LABELS[event.type]}
            {detail && ' · '}
          </span>
          {detail}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5">
        {/* Heure LOCALE en avant (R5), KST en référence dessous. */}
        {isConcert && (
          <span className="tabular text-muted-foreground text-[11px]">
            {dayRange(event.start_at, event.end_at)}
          </span>
        )}
        {allDay ? null : isTimeTBA(event) ? (
          <span className="tabular text-muted-foreground text-[11px]">Time TBA</span>
        ) : (
          <>
            <span className="tabular text-muted-foreground flex items-center gap-1 text-[11px]">
              <LocalTime iso={event.start_at} withZone={false} fallback="—" />
              {/* La ligne ouvre YouTube dans un nouvel onglet (stage d'un music
                  show) : l'user doit le voir avant de cliquer (audit UX 2026-07-04). */}
              {external && (
                <ExternalLink className="text-faint size-3" aria-label="Opens YouTube" />
              )}
            </span>
            <span className="tabular text-muted-foreground text-[11px]">
              {kstTime24h(event.start_at)} KST
            </span>
          </>
        )}
        {withCountdown && dday === 'D-DAY' && !allDay && !isTimeTBA(event) && (
          <Countdown targetIso={event.start_at} variant="inline" />
        )}
      </span>
    </Link>
  )
}
