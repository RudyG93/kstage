import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeDb, type Row } from '../../../../tests/helpers/fake-db'
import { generateShowSlots } from '@/lib/events/show-slots'
import type { ShowSchedule } from '@/lib/events/show-schedule'
import { newEpisodeStart, parseGrid, syncBroadcastGrid } from './broadcast-grid'

/** Le reste de la journée : seul le nombre de programmes compte. */
const restOfDay = Array.from({ length: 14 }, (_, i) => ({
  Title: `프로그램 ${i}`,
  StartTime: '0500',
}))

/** Ce que la grille disait le 1er janvier 2027. */
const GRID: Record<string, Row[]> = {
  // MBC, samedi 2 janvier : le festival du 31, rediffusé à la place de Music Core.
  'TV 20270102': [...restOfDay, { Title: '2026 MBC 가요대제전 슈퍼스테이지', StartTime: '1450' }],
  'TV 20270109': [...restOfDay, { Title: '쇼! 음악중심(Live)', StartTime: '1520' }],
  // MBC M, mercredi 6 janvier : le même festival. Le 13 n'est pas encore publié.
  'MBCPlus 20270106': [...restOfDay, { ProgramTitle: '2026 MBC 가요대제전 ', StartTime: '1700' }],
  'MBCPlus 20270113': [],
}

const serveGrid = (grid: Record<string, Row[] | undefined> = GRID) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async (address: string) => {
      const url = new URL(address)
      const day = grid[`${url.pathname.split('/').pop()} ${url.searchParams.get('sDate')}`]
      return day ? Response.json(day) : new Response('', { status: 500 })
    }),
  )

afterEach(() => vi.unstubAllGlobals())

/** La base au soir du 1er janvier : un faux programme, lu le 29 décembre, attendait le 2. */
const database = () => ({
  show_episodes: [
    { show_title: 'Show Champion', kst_day: '2026-12-09', episode_number: 622 },
    { show_title: 'Music Core', kst_day: '2026-12-19', episode_number: 975 },
    { show_title: 'Music Core', kst_day: '2027-01-02', start_at: '2027-01-02T06:15:00.000Z' },
  ] as Row[],
  show_preemptions: [] as Row[],
  event_notifications: [{ event_id: 'faux' }] as Row[],
  events: [
    {
      id: 'faux',
      type: 'music_show',
      title: 'Music Core',
      lineup_state: 'announced',
      start_at: '2027-01-02T06:15:00.000Z',
    },
  ] as Row[],
})
const now = new Date('2027-01-01T11:51:00Z')

describe('la grille officielle de MBC', () => {
  it('retire Music Core du 2 janvier 2027, et son faux programme', async () => {
    serveGrid()
    const db = database()
    const report = await syncBroadcastGrid(fakeDb(db), now)

    expect(report.cancelled).toEqual(['Music Core 2027-01-02', 'Show Champion 2027-01-06'])
    expect(report.errors).toEqual([])
    expect(db.events).toEqual([])
    expect(db.event_notifications).toEqual([])

    // Ce que le calendrier affiche ensuite.
    const slots = generateShowSlots({
      fromIso: now.toISOString(),
      toIso: '2027-01-10T15:00:00.000Z',
      existing: [],
      schedule: {
        off: db.show_preemptions,
        episodes: db.show_episodes.filter((e) => String(e.kst_day) >= '2027-01-01'),
      } as unknown as ShowSchedule,
      nowMs: now.getTime(),
    })
    const shown = slots
      .filter((s) => ['Music Core', 'Show Champion'].includes(s.title))
      .map((s) => `${s.title} ${s.start_at} ${s.status}`)
    expect(shown).toEqual(['Music Core 2027-01-09T06:20:00.000Z confirmed'])
  })

  it('lève l’annulation si l’émission revient dans la grille', async () => {
    serveGrid({ ...GRID, 'TV 20270102': GRID['TV 20270109'] })
    const db = database()
    db.show_preemptions.push({ show_title: 'Music Core', kst_day: '2027-01-02' })
    await syncBroadcastGrid(fakeDb(db), now)
    expect(db.show_preemptions.map((p) => p.show_title)).toEqual(['Show Champion'])
  })

  it('une chaîne illisible ne change rien, et se signale', async () => {
    serveGrid({ 'MBCPlus 20270106': [] })
    const db = database()
    const { errors } = await syncBroadcastGrid(fakeDb(db), now)
    expect(errors).toEqual([
      'Music Core 2027-01-02 : HTTP 500',
      'Music Core 2027-01-09 : HTTP 500',
      'Show Champion 2027-01-06 : grille vide',
      'Show Champion 2027-01-13 : HTTP 500',
    ])
    expect(db.show_preemptions).toEqual([])
    expect(db.events).toHaveLength(1)
  })
})

describe('newEpisodeStart', () => {
  const champion = (title: string, start = '1700') =>
    newEpisodeStart(parseGrid([{ ProgramTitle: title, StartTime: start }]), /쇼\s*챔피언/, 622)

  it('une rediffusion n’est pas une émission', () => {
    // 23 et 30 décembre 2026, en pleine pause.
    expect(champion('쇼 챔피언 619회', '1706')).toBeNull()
    expect(champion('쇼 챔피언 622회')).toBeNull()
  })

  it('un numéro nouveau, ou aucun numéro : elle a lieu', () => {
    expect(champion('쇼 챔피언 623회')).toBe('1700')
    expect(champion('쇼챔피언 연말 결산')).toBe('1700')
  })

  it('une réponse d’une autre forme ne vaut pas une grille', () => {
    expect(parseGrid({ error: 'x' })).toEqual([])
    expect(parseGrid([null, { Title: 'x' }, { Title: 'x', StartTime: 'bientôt' }])).toEqual([])
  })
})
