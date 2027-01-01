import { sharedCache } from '@/lib/cache'
import type { GroupedUpcomingEvent } from '@/lib/events/grouping'
import { getEventsForMonth } from '@/lib/events/queries'
import { getAnniversariesForMonth } from '@/lib/events/anniversaries'
import { generateShowSlots } from '@/lib/events/show-slots'
import { getShowSchedule } from '@/lib/events/show-schedule'
import { getMonthRangeInZone } from '@/lib/events/date'
import { getSoloists } from '@/lib/follows/soloists'

/**
 * Mois calendrier COMPLET (db + anniversaires + slots synthétiques), trié —
 * assemblage partagé entre la page /calendar (rendu initial SSR) et le route
 * handler /api/calendar/month (navigation de mois 100 % client, round
 * 2026-07-18 : le changement de mois était une navigation RSC complète).
 *
 * Gardé 15 min et partagé : un mois est le même pour tous les visiteurs d'un
 * fuseau. Les scrapers le vident dès qu'ils ajoutent quelque chose (`events`).
 */
export const getCalendarMonthEvents = sharedCache(loadMonth, ['calendar-month'], {
  revalidate: 900,
  tags: ['events', 'groups', 'members'],
})

async function loadMonth(
  year: number,
  month: number,
  timeZone: string,
): Promise<GroupedUpcomingEvent[]> {
  const [dbEvents, anniversaries, schedule, soloists] = await Promise.all([
    // La fenêtre suit le fuseau du viewer : la grille range les events par
    // jour civil LOCAL (groupEventsByEventDay), donc une fenêtre KST laissait
    // les bords du mois sans cellule nulle part.
    getEventsForMonth({ year, month, timeZone, withDiscreet: true }),
    // Les anniversaires sont des dates pures ancrées minuit KST et relus en
    // KST par eventDayKey : leur mois se calcule bien en KST.
    getAnniversariesForMonth({ year, month }),
    getShowSchedule(),
    getSoloists(),
  ])
  const homes = Map.groupBy(soloists, ({ soloId }) => soloId)
  const { startISO, endISO } = getMonthRangeInZone(year, month, timeZone)
  const showSlots = generateShowSlots({
    fromIso: startISO,
    toIso: endISO,
    existing: dbEvents,
    schedule,
  })
  return [
    ...dbEvents.map((event) => {
      const theirs = homes.get(event.group_id)?.map(({ groupSlug }) => groupSlug)
      return theirs ? { ...event, homes: theirs } : event
    }),
    ...anniversaries,
    ...showSlots,
  ]
    .sort((a, b) => a.start_at.localeCompare(b.start_at))
    .map(slimForCalendar)
}

/**
 * Dégraissage flight (audit perf 2026-08-20 : /calendar = 180 Ko de RSC
 * inline, 49 % du HTML) : tout le mois part dans les props du provider client
 * ET dans le JSON de /api/calendar/month, mais la chaîne calendrier (grille,
 * QueueRow, eventHref, grouping) ne lit jamais source_url ni les visuels
 * larges du groupe (image_landscape/banner_url/color_hex — vérifié par grep,
 * seuls slug/name/image_url servent). NULL les champs lourds non consommés :
 * type préservé (tous nullable), ~0,5 Ko gagné par event × ~100 events × 2
 * (SSR + hydratation).
 */
function slimForCalendar(e: GroupedUpcomingEvent): GroupedUpcomingEvent {
  return {
    ...e,
    source_url: null,
    teaser_url: null,
    groups: e.groups
      ? { ...e.groups, color_hex: null, image_landscape: null, banner_url: null }
      : e.groups,
  }
}
