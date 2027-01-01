/**
 * La grille officielle de MBC dit, une dizaine de jours à l'avance, si Music Core et Show
 * Champion passent, et à quelle heure. Sans elle, le calendrier supposait une émission par
 * semaine : le 1er janvier 2027, il annonçait encore Music Core pour le lendemain, alors que
 * MBC rediffusait son festival à sa place.
 *
 * On n'en garde que ce fait, avec un lien : la grille elle-même appartient à MBC.
 */
import { kstDayKey } from '@/lib/events/date'
import type { ServiceClient } from '@/lib/supabase/service'
import { USER_AGENT } from '@/lib/user-agent'
import { cancelEpisode } from './preemptions'
import { kstDateTimeToIso } from './slots'
import { SHOW_DESCRIPTORS, type ShowId } from './types'

const GRIDS: { show: ShowId; url: string; title: RegExp }[] = [
  {
    show: 'music-core',
    url: 'https://control.imbc.com/Schedule/TV?sType=ALL&sDate=',
    title: /음악\s*중심/,
  },
  {
    show: 'show-champion',
    url: 'https://control.imbc.com/Schedule/MBCPlus?sType=P_music&sDate=',
    title: /쇼\s*챔피언/,
  },
]

/** La même grille, pour un humain. */
const GRID_PAGE = 'https://schedule.imbc.com/?date='

/** Une journée publiée compte 15 à 21 programmes ; pas encore publiée, aucun. */
const FULL_DAY = 10
const DAY_MS = 86_400_000

interface Program {
  title: string
  /** « 1520 » */
  start: string
}

/** Pure : les programmes d'une journée. Les deux chaînes n'ont pas les mêmes champs. */
export function parseGrid(json: unknown): Program[] {
  if (!Array.isArray(json)) return []
  return json.flatMap((program: Record<string, unknown> | null) => {
    const title = program?.Title ?? program?.ProgramTitle
    const start = program?.StartTime
    return typeof title === 'string' && typeof start === 'string' && /^\d{4}$/.test(start)
      ? [{ title, start }]
      : []
  })
}

/**
 * L'heure du nouvel épisode, ou null s'il n'y en a pas ce jour-là. Pendant ses pauses, Show
 * Champion se rediffuse à la même heure : « 쇼 챔피언 619회 » le 23 décembre, après le 622.
 */
export function newEpisodeStart(
  programs: readonly Program[],
  title: RegExp,
  lastEpisode: number,
): string | null {
  const isRerun = (program: Program) =>
    Number(/(\d+)\s*회/.exec(program.title)?.[1] ?? Infinity) <= lastEpisode
  return programs.find((p) => title.test(p.title) && !isRerun(p))?.start ?? null
}

async function readGrid(url: string): Promise<Program[]> {
  const res = await fetch(url, {
    headers: { 'user-agent': USER_AGENT },
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return parseGrid(await res.json())
}

/** Cette semaine et la suivante, aujourd'hui compris. */
function nextAirDays(weekday: number, today: string): string[] {
  const todayMs = Date.parse(today)
  const wait = (weekday - new Date(todayMs).getUTCDay() + 7) % 7
  return [wait, wait + 7].map((days) =>
    new Date(todayMs + days * DAY_MS).toISOString().slice(0, 10),
  )
}

export interface GridReport {
  /** « Music Core|2027-01-09 » → son heure officielle. */
  times: Map<string, string>
  cancelled: string[]
  errors: string[]
}

/** Confirme ou annule les prochains épisodes. Une chaîne illisible ne change rien. */
export async function syncBroadcastGrid(
  supabase: ServiceClient,
  now = new Date(),
): Promise<GridReport> {
  const report: GridReport = { times: new Map(), cancelled: [], errors: [] }
  const today = kstDayKey(now.toISOString())
  for (const grid of GRIDS) {
    const show = SHOW_DESCRIPTORS.find((s) => s.id === grid.show)!
    const { data: aired } = await supabase
      .from('show_episodes')
      .select('episode_number')
      .eq('show_title', show.displayName)
      .lt('kst_day', today)
      .not('episode_number', 'is', null)
      .order('episode_number', { ascending: false })
      .limit(1)
      .maybeSingle()

    for (const [week, kstDay] of nextAirDays(show.slot.weekday, today).entries()) {
      const ymd = kstDay.replaceAll('-', '')
      try {
        const programs = await readGrid(grid.url + ymd)
        if (programs.length < FULL_DAY) {
          if (week === 0) throw new Error('grille vide')
          continue
        }
        const start = newEpisodeStart(programs, grid.title, aired?.episode_number ?? 0)
        const [year, month, day] = kstDay.split('-').map(Number)
        const startAt =
          start &&
          kstDateTimeToIso(year, month, day, Number(start.slice(0, 2)), Number(start.slice(2)))
        if (startAt) {
          await confirmEpisode(supabase, show.displayName, kstDay, startAt)
          report.times.set(`${show.displayName}|${kstDay}`, startAt)
        } else {
          await cancelEpisode(supabase, {
            showTitle: show.displayName,
            kstDay,
            sourceUrl: GRID_PAGE + ymd,
          })
          report.cancelled.push(`${show.displayName} ${kstDay}`)
        }
      } catch (e) {
        report.errors.push(`${show.displayName} ${kstDay} : ${e instanceof Error ? e.message : e}`)
      }
    }
  }
  return report
}

async function confirmEpisode(
  supabase: ServiceClient,
  showTitle: string,
  kstDay: string,
  startAt: string,
) {
  const { error } = await supabase
    .from('show_episodes')
    .upsert([{ show_title: showTitle, kst_day: kstDay, start_at: startAt }], {
      onConflict: 'show_title,kst_day',
    })
  if (error) throw new Error(error.message)
  await supabase.from('show_preemptions').delete().eq('show_title', showTitle).eq('kst_day', kstDay)
}
