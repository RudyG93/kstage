import type { Route } from 'next'
import Link from '@/components/ui/link'
import { ExternalLink } from 'lucide-react'
import { EventThumb } from '@/components/events/event-thumb'
import { Countdown } from '@/components/home/countdown'
import {
  dayRange,
  eventDDay,
  eventDayKey,
  isEventToday,
  isOut,
  isTimeTBA,
  kstDayKey,
  kstTime24h,
} from '@/lib/events/date'
import { EVENT_TYPE_COLORS, EVENT_TYPE_LABELS, eventTypeTint } from '@/lib/events/labels'
import { artistOf, nameInLineup } from '@/lib/events/listen'
import { displayEventTitle } from '@/lib/events/title'
import { episodeHref, eventHref, isExternalHref } from '@/lib/events/href'
import { lineupLabel, type GroupedUpcomingEvent } from '@/lib/events/grouping'
import { isDoubtful, isSyntheticSlot } from '@/lib/events/show-slots'
import { LocalTime } from '@/components/local-time'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

// Ligne dense de queue : colonne D-day, tag type, titre + sous-titre, heure KST. Partagée par home, calendar,
// fiche groupe et search. Hauteur de contenu 40px + padding → hit ≥44px.
export function QueueRow({
  event,
  timeZone,
  withCountdown = false,
  withDday = true,
  lineupDisplay = 'truncate',
}: {
  event: GroupedUpcomingEvent
  // Fuseau du viewer — REQUIS : un défaut KST silencieux a déjà produit des
  // D-day KST à côté d'une grille en fuseau viewer (bug du 2026-07-17).
  timeZone: string
  // Countdown inline « in 07:22:14 » (teal) pour les events du soir.
  withCountdown?: boolean
  // false : la date est déjà écrite en grand à côté (accueil).
  withDday?: boolean
  // 'full' : lineup complet multi-ligne (liste de jour du calendrier = la
  // fiche épisode de facto) ; 'truncate' : « A, B, C & N more » (home, search).
  lineupDisplay?: 'truncate' | 'full'
}) {
  const t = useT()
  const color = EVENT_TYPE_COLORS[event.type]
  const group = event.groups
  const lineup = event.lineup && event.lineup.length >= 2 ? event.lineup : null
  // Épisode groupé (music show multi-groupes, cf. foldEvents) :
  // le seul « lieu » commun au lineup est le jour dans le calendrier — jamais
  // la page d'un groupe arbitraire. Une chanson à plusieurs, elle, a sa page.
  const isEpisode = lineup !== null && event.type === 'music_show'
  // Slot synthétique (show-slots.ts) : pas de groupe → son « lieu » est le
  // jour dans le calendrier, comme un épisode groupé.
  const slot = isSyntheticSlot(event)
  const dayKey = isEpisode || slot ? eventDayKey(event, timeZone) : null
  // Épisode groupé réel → page épisode ; slot synthétique
  // « Lineup TBA » → jour du calendrier (pas de page tant que rien n'est connu).
  const calendarHref = dayKey ? `/calendar?month=${dayKey.slice(0, 7)}&day=${dayKey}` : null
  const href = slot
    ? (calendarHref ?? eventHref(event))
    : isEpisode
      ? (episodeHref(event) ?? calendarHref ?? eventHref(event))
      : eventHref(event)
  const external = isExternalHref(href)
  // Dates pures : aucune heure à afficher (le « 00:00 KST » de l'ancrage
  // technique n'est pas une heure d'événement).
  const allDay = event.type === 'anniversary' || event.type === 'concert'
  // La date est déjà écrite à côté, mais pas qu'un concert dure deux soirs.
  const lastsDays = event.end_at && kstDayKey(event.end_at) > kstDayKey(event.start_at)
  const names = lineup?.map((e) => (e.groups ? nameInLineup({ ...e, groups: e.groups }) : '?'))
  // « Hwasa — 31 » sur la page de Hwasa : inutile de répéter son nom dessous.
  const groupName =
    event.type === 'anniversary' && group?.name && event.title.startsWith(group.name)
      ? undefined
      : group && artistOf({ ...event, groups: group })
  const detail = names
    ? lineupDisplay === 'full'
      ? names.join(', ')
      : lineupLabel(names, t)
    : slot
      ? t(isDoubtful(event) ? 'To be confirmed' : 'Lineup TBA')
      : [groupName, event.album].filter(Boolean).join(' · ')

  return (
    <Link
      href={href as Route}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className="hover:bg-secondary/60 focus-visible:ring-primary/40 flex min-h-[44px] items-center gap-2.5 px-3 py-2 transition-colors outline-none focus-visible:ring-2"
    >
      {withDday && (
        <span className="tabular w-[38px] shrink-0 text-xs font-bold" style={{ color }}>
          {eventDDay(event, timeZone, t)}
        </span>
      )}
      <EventThumb event={event} />
      <span
        className="label-data-inline hidden shrink-0 rounded-sm px-1.5 py-1 text-[11px] sm:block"
        style={{ color, backgroundColor: eventTypeTint(color) }}
      >
        {t(EVENT_TYPE_LABELS[event.type])}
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
            {t(EVENT_TYPE_LABELS[event.type])}
            {detail && ' · '}
          </span>
          {detail}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5">
        {/* Heure LOCALE en avant, KST en référence dessous. */}
        {allDay && (withDday || lastsDays) && (
          <span className="tabular text-muted-foreground text-[11px]">
            {dayRange(event.start_at, event.end_at, t.locale)}
          </span>
        )}
        {/* Une sortie est un jour. Son heure ne sert qu'avant, et si on la connaît. */}
        {isOut(event, timeZone) ? (
          <span className="text-muted-foreground text-[11px] font-medium">{t('Out')}</span>
        ) : allDay || isTimeTBA(event) ? null : (
          <>
            <span className="tabular text-muted-foreground flex items-center gap-1 text-[11px]">
              <LocalTime iso={event.start_at} withZone={false} fallback="—" />
              {/* La ligne ouvre YouTube dans un nouvel onglet (stage d'un music
                  show) : l'user doit le voir avant de cliquer (audit UX 2026-07-04). */}
              {external && (
                <ExternalLink className="text-faint size-3" aria-label={t('Opens YouTube')} />
              )}
            </span>
            <span className="tabular text-muted-foreground text-[11px]">
              {kstTime24h(event.start_at)} KST
            </span>
          </>
        )}
        {withCountdown &&
          !allDay &&
          isEventToday(event, timeZone) &&
          !isTimeTBA(event) &&
          !isOut(event, timeZone) && <Countdown targetIso={event.start_at} variant="inline" />}
      </span>
    </Link>
  )
}
