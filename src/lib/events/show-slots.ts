import { SHOW_DESCRIPTORS, type ShowId } from '@/lib/scrapers/music-shows/types'
import { kstDayKey } from './date'
import type { UpcomingEvent } from './queries'
import type { ShowSchedule } from './show-schedule'

// Créneaux hebdo synthétiques des music shows : générés à la lecture comme les anniversaires — JAMAIS en DB.
// Les programmes ne sortent qu'un à trois jours avant : sans ces créneaux, le
// calendrier paraissait vide. Le jour habituel n'est qu'une supposition : la
// grille du diffuseur donne la vraie heure quand on l'a, et les jours sans
// émission n'ont pas de créneau. Le programme, une fois connu, prend la place
// (dédup par (title, jour KST)). Pas de push sur du synthétique, pas d'iCal
// (feed perso = groupes suivis uniquement).

const KST_OFFSET_MS = 9 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

/** Un slot synthétique se reconnaît à son id — utilisé par QueueRow pour le
 *  href (le « lieu » d'un slot est son jour de calendrier) et le sous-titre. */
export function isSyntheticSlot(event: { id: string }): boolean {
  return event.id.startsWith('slot-')
}

/**
 * Slots des shows HEBDOMADAIRES dans [fromIso, toIso) — The Show ne diffuse plus
 * chaque semaine, lui promettre un mardi serait faux —, moins ceux couverts par un vrai
 * music_show du même show le même jour KST. La borne basse est TOUJOURS
 * clampée à maintenant (invariant interne : jamais de slot dans le passé, pas
 * de fausse histoire). Défauts : fromIso = maintenant, toIso = from + 7 j.
 * `nowMs` n'est injecté que par les tests (déterminisme) — les composants
 * serveur ne doivent pas appeler Date.now() en render (lint react purity).
 */
export function generateShowSlots(opts: {
  fromIso?: string
  toIso?: string
  existing: readonly { type: string; title: string; start_at: string }[]
  schedule?: ShowSchedule
  nowMs?: number
}): UpcomingEvent[] {
  const nowMs = opts.nowMs ?? Date.now()
  const fromMs = Math.max(opts.fromIso ? Date.parse(opts.fromIso) : nowMs, nowMs)
  const toMs = opts.toIso ? Date.parse(opts.toIso) : fromMs + 7 * DAY_MS
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs) return []

  const { off, startOf } = readSchedule(opts.schedule)
  // Jours KST couverts par un vrai épisode, par show (title = displayName) —
  // les jours sans émission comptent comme couverts (rien à afficher).
  const covered = new Set([
    ...opts.existing
      .filter((e) => e.type === 'music_show')
      .map((e) => `${e.title}|${kstDayKey(e.start_at)}`),
    ...off,
  ])

  const out: UpcomingEvent[] = []
  // Balaye les jours KST de la fenêtre (≤ ~35 itérations pour un mois).
  for (
    let dayStartKst = startOfKstDay(fromMs);
    dayStartKst < toMs + KST_OFFSET_MS;
    dayStartKst += DAY_MS
  ) {
    const kst = new Date(dayStartKst)
    const weekday = kst.getUTCDay()
    for (const show of SHOW_DESCRIPTORS) {
      if (!show.weekly || show.slot.weekday !== weekday) continue
      const dayKey = kst.toISOString().slice(0, 10)
      if (covered.has(`${show.displayName}|${dayKey}`)) continue
      const known = startOf.get(`${show.displayName}|${dayKey}`)
      const startMs = known ?? usualStartMs(dayStartKst, show.slot)
      if (startMs < fromMs || startMs >= toMs) continue
      out.push({
        id: `slot-${show.id}-${dayKey}`,
        group_id: '',
        slug: null,
        title: show.displayName,
        type: 'music_show',
        start_at: new Date(startMs).toISOString(),
        status: known ? 'confirmed' : 'tentative',
        episode_number: null,
        source_url: null,
        stage_url: null,
        teaser_url: null,
        end_at: null,
        groups: null,
      } as unknown as UpcomingEvent)
    }
  }
  return out.sort((a, b) => a.start_at.localeCompare(b.start_at))
}

/** Sans rien de publié la veille au soir, une émission supposée devient douteuse. */
const LINEUPS_ARE_OUT_MS = 17 * 60 * 60 * 1000

/**
 * Les programmes sortent au plus tard la veille. Passé ce délai, une émission sans programme que
 * son diffuseur n'a pas confirmée n'est plus « à venir » : elle n'a peut-être pas lieu.
 */
export const isDoubtful = (
  { status, start_at }: { status: string | null; start_at: string },
  nowMs = Date.now(),
) => status === 'tentative' && Date.parse(start_at) - nowMs < LINEUPS_ARE_OUT_MS

export interface NextEpisode {
  showId: ShowId
  startAt: string
  status: 'confirmed' | 'tentative'
  /** L'émission saute au moins une semaine avant ce jour-là, et personne n'a confirmé son retour. */
  onBreak: boolean
}

/**
 * Prochain rendez-vous de chaque émission hebdomadaire. Pendant une pause, le
 * premier créneau qui n'est pas annulé : « au plus tôt », car les diffuseurs
 * n'annoncent pas toujours leur reprise.
 */
export function nextEpisodes(schedule: ShowSchedule, nowMs = Date.now()): NextEpisode[] {
  const { off, startOf } = readSchedule(schedule)
  const today = startOfKstDay(nowMs)
  return SHOW_DESCRIPTORS.flatMap((show): NextEpisode[] => {
    if (!show.weekly) return []
    let skipped = false
    for (let dayMs = today; dayMs < today + 70 * DAY_MS; dayMs += DAY_MS) {
      if (new Date(dayMs).getUTCDay() !== show.slot.weekday) continue
      const key = `${show.displayName}|${new Date(dayMs).toISOString().slice(0, 10)}`
      const known = startOf.get(key)
      const startMs = known ?? usualStartMs(dayMs, show.slot)
      // Encore à l'antenne pendant une heure et demie après le début.
      if (startMs + 90 * 60_000 < nowMs) continue
      if (off.has(key)) {
        skipped = true
        continue
      }
      return [
        {
          showId: show.id,
          startAt: new Date(startMs).toISOString(),
          status: known ? 'confirmed' : 'tentative',
          onBreak: skipped && !known,
        },
      ]
    }
    return []
  }).toSorted((a, b) => a.startAt.localeCompare(b.startAt))
}

const keyOf = (row: { show_title: string; kst_day: string }) => `${row.show_title}|${row.kst_day}`

function readSchedule({ off, episodes }: ShowSchedule = { off: [], episodes: [] }) {
  return {
    off: new Set(off.map(keyOf)),
    startOf: new Map(episodes.map((e) => [keyOf(e), Date.parse(e.start_at)])),
  }
}

const usualStartMs = (dayStartKst: number, { hour, minute }: { hour: number; minute: number }) =>
  dayStartKst + (hour * 60 + minute) * 60_000 - KST_OFFSET_MS

/** Minuit KST (en ms « KST-shifted » : UTC + 9h) du jour contenant `utcMs`. */
function startOfKstDay(utcMs: number): number {
  const shifted = utcMs + KST_OFFSET_MS
  return shifted - (shifted % DAY_MS)
}
