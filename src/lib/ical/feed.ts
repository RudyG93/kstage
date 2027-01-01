// Mapping domaine → IcsEvent[] — logique pure, testée. La route fournit les
// rows (superset d'UpcomingEvent avec end_at/created_at) et les anniversaires
// générés ; on produit le VCALENDAR complet.
//
// Music shows : mêmes règles que l'affichage in-app (foldEvents) —
// 1 VEVENT par épisode pré-diffusion ; post-enrichissement stage-links les
// lignes portent chacune leur stage YouTube et restent individuelles (miroir
// exact du feed in-app, assumé).

import { isTimeTBA, kstDayKey } from '@/lib/events/date'
import { artistOf, nameInLineup } from '@/lib/events/listen'
import { displayEventTitle } from '@/lib/events/title'
import { eventHref } from '@/lib/events/href'
import { foldEvents, lineupLabel } from '@/lib/events/grouping'
import { EVENT_TYPE_LABELS } from '@/lib/events/labels'
import { slugify } from '@/lib/events/slug'
import type { UpcomingEvent } from '@/lib/events/queries'
import { buildIcsCalendar, icsDateTimeUtc, type IcsEvent } from './build'
import type { Translate } from '@/lib/i18n/translate'

export type FeedEventRow = UpcomingEvent & {
  end_at?: string | null
  created_at?: string | null
  /** Un concert : où il a lieu. */
  venue?: string | null
  city?: string | null
}

const HOUR_MS = 60 * 60 * 1000

/** 'YYYY-MM-DD' + n jours (UTC-safe). */
function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

const wholeDays = (day: string, last = day) => ({
  start: { kind: 'date' as const, day },
  end: { kind: 'date' as const, day: addDays(last, 1) },
})

function absoluteUrl(href: string, siteUrl: string): string {
  return href.startsWith('/') ? `${siteUrl}${href}` : href
}

/** « aespa — Karina — 27 », mais « Jennie — 31 » : une soliste EST son groupe. */
function withGroup(title: string, group: string | undefined): string {
  return !group || title.startsWith(`${group} — `) ? title : `${group} — ${title}`
}

export function buildCalendarFeed(input: {
  events: readonly FeedEventRow[]
  anniversaries: readonly UpcomingEvent[]
  siteUrl: string
  t: Translate
}): string {
  const { t } = input
  const icsEvents: IcsEvent[] = []

  for (const e of foldEvents(input.events)) {
    const row = e as FeedEventRow
    const lineup = e.lineup && e.lineup.length >= 2 ? e.lineup : null
    const isEpisode = e.type === 'music_show'
    const title = displayEventTitle(
      e.title,
      lineup ? undefined : e.groups?.name,
      e.episode_number,
      e.type,
    )
    // UID d'un épisode fusionné, ou d'une chanson à plusieurs : la clé de fusion
    // (title|start), PAS l'id du représentant — il churnerait avec les follows de l'user.
    const uid = lineup
      ? `${isEpisode ? `mshow-${slugify(e.title)}` : `release-${slugify(title)}`}-${icsDateTimeUtc(e.start_at)}@kstage`
      : `${e.id}@kstage`
    const summary = lineup
      ? `${title} — ${lineupLabel(
          lineup.map((l) => (l.groups ? nameInLineup({ ...l, groups: l.groups }) : '?')),
          t,
        )}`
      : `${e.groups ? artistOf({ ...e, groups: e.groups }) : 'K-pop'} — ${title}`
    const startMs = new Date(e.start_at).getTime()
    if (e.type === 'concert' && e.groups) {
      const { venue, city } = row
      icsEvents.push({
        uid,
        summary: city
          ? t('{artist} in concert, {city}', { artist: e.groups.name, city })
          : `${e.groups.name} — ${title}`,
        // Deux soirs de suite : un seul événement, de deux jours.
        ...wholeDays(kstDayKey(e.start_at), kstDayKey(row.end_at ?? e.start_at)),
        description: t('{type} · via KStage', { type: t('Concert') }),
        location: [venue, city].filter(Boolean).join(', '),
        url: absoluteUrl(eventHref(e), input.siteUrl),
        dtstampIso: row.created_at ?? e.start_at,
      })
      continue
    }
    icsEvents.push({
      uid,
      summary,
      // Sans heure connue, une journée entière : minuit à Séoul s'affichait la
      // veille à 16 h à Paris.
      ...(isTimeTBA(e)
        ? wholeDays(kstDayKey(e.start_at))
        : {
            start: { kind: 'datetime' as const, iso: e.start_at },
            // Pas de durée fiable en DB → bloc d'1 h, lisible en grille calendrier.
            end: {
              kind: 'datetime' as const,
              iso: row.end_at ?? new Date(startMs + HOUR_MS).toISOString(),
            },
          }),
      description: t('{type} · via KStage', { type: t(EVENT_TYPE_LABELS[e.type]) }),
      url: absoluteUrl(lineup && isEpisode ? '/calendar' : eventHref(e), input.siteUrl),
      dtstampIso: row.created_at ?? e.start_at,
    })
  }

  for (const a of input.anniversaries) {
    // All-day sur le jour KST : en horaire, minuit KST s'afficherait la veille
    // au soir dans les fuseaux occidentaux. DTEND explicite j+1.
    const day = kstDayKey(a.start_at)
    icsEvents.push({
      // L'id généré (anniv-bday-…) n'a pas l'année → on l'ajoute, sinon
      // l'occurrence 2027 réutiliserait l'UID 2026.
      uid: `${a.id}-${day.slice(0, 4)}@kstage`,
      summary: withGroup(a.title, a.groups?.name),
      ...wholeDays(day),
      description: t('{type} · via KStage', { type: t('Birthday') }),
      url: absoluteUrl(eventHref(a), input.siteUrl),
      dtstampIso: a.start_at,
    })
  }

  // Ordre d'entrée conservé (queries triées par start_at) → sortie déterministe.
  return buildIcsCalendar(icsEvents, { calName: `KStage — ${t('My groups')}` })
}
