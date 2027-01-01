// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ComebackPoster } from '@/components/events/comeback-poster'
import { QueueRow } from '@/components/events/queue-row'
import { UpcomingPanel } from '@/components/events/upcoming-panel'
import { GroupCard } from '@/components/groups/group-card'
import { YourWeek } from '@/components/home/your-week'
import { buildAgenda } from '@/lib/events/agenda'
import { foldEvents } from '@/lib/events/grouping'
import type { UpcomingEvent } from '@/lib/events/queries'
import { generateShowSlots } from '@/lib/events/show-slots'

vi.mock('@/lib/follows/actions', () => ({ toggleFollow: vi.fn() }))

/**
 * Une liste « À venir » dit tout ce qui vient. Le 28 décembre 2026, la page
 * d'oftheblue annonçait « J-14 » en haut et « Rien de prévu » dessous : la sortie à
 * l'affiche était retirée de la liste. Vingt-deux artistes étaient dans ce cas,
 * concerts compris. Mêmes données, et on lit l'écran.
 */
const OUT_OF_THE_BLUE = {
  id: 'out-of-the-blue',
  group_id: 'oftheblue',
  slug: null,
  type: 'release',
  title: 'Out of the Blue',
  status: 'tentative',
  start_at: '2027-01-10T15:00:00Z',
  end_at: null,
  groups: { slug: 'oftheblue', name: 'oftheblue', debut_date: '2027-01-11' },
} as UpcomingEvent

const panelText = (events: UpcomingEvent[], hasConcerts = false) =>
  render(
    <UpcomingPanel
      events={foldEvents(events)}
      hasConcerts={hasConcerts}
      groupSlug="oftheblue"
      timeZone="Asia/Tokyo"
    />,
  ).container.textContent

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime('2026-12-28T01:11:00Z')
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('« À venir »', () => {
  it('montre la sortie, même déjà à l’affiche', () => {
    const text = panelText([OUT_OF_THE_BLUE])
    expect(text).toContain('Out of the Blue')
    expect(text).toContain('D-14')
    expect(text).not.toContain('Nothing scheduled')
  })

  it('ne dit pas « rien de prévu » au-dessus de dates de tournée', () => {
    expect(panelText([], true)).toBe('')
    expect(panelText([])).toContain('Nothing scheduled yet.')
  })

  it('aucune page ne retire de ses listes la sortie à l’affiche', () => {
    const app = join(process.cwd(), 'src/app')
    const pages = readdirSync(app, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.tsx'))
      .map((file) => ({ file, source: readFileSync(join(app, file), 'utf8') }))
      .filter(({ source }) => source.includes('isComeback'))
    expect(pages.length).toBeGreaterThanOrEqual(3)
    for (const { file, source } of pages) {
      expect(source, file).not.toMatch(/filter\(\(?(?:e|event)\)?\s*=>\s*[^)]*!==\s*\w+/)
    }
  })
})

/** Stray Kids à Séoul les 1er et 2 janvier 2027 : « Ta semaine » n'en disait rien. On lit l'écran. */
describe('« Ta semaine » montre les concerts de mes groupes', () => {
  const night = (id: string, start_at: string, end_at: string) =>
    ({
      ...OUT_OF_THE_BLUE,
      id,
      type: 'concert',
      status: 'confirmed',
      title: `${id} — Run It`,
      start_at,
      end_at,
      groups: { slug: 'stray-kids', artist_slug: null, name: 'Stray Kids' },
    }) as UpcomingEvent

  it('ce soir, demain, et combien de soirs', () => {
    vi.setSystemTime('2027-01-02T03:00:00Z')
    const agenda = buildAgenda(
      [
        night('Seoul', '2026-12-31T15:00:00Z', '2027-01-01T15:00:00Z'),
        night('Tokyo', '2027-01-02T15:00:00Z', '2027-01-02T15:00:00Z'),
      ],
      'Asia/Tokyo',
    )
    const { container } = render(
      <YourWeek agenda={agenda} timeZone="Asia/Tokyo" isGlobal={false} />,
    )
    const days = [...container.querySelectorAll('ul > li')].map((day) => day.textContent)
    expect(days).toHaveLength(2)
    expect(days[0]).toMatch(/^Sat2Jan.*Seoul — Run It.*Stray Kids.*Jan 1–2$/)
    expect(days[1]).toMatch(/^Sun3Jan.*Tokyo — Run It.*Stray Kids$/)
  })
})

describe('un groupe qui débute ne fait pas un « comeback »', () => {
  it('sur l’affiche', () => {
    const text = render(
      <ComebackPoster event={OUT_OF_THE_BLUE} timeZone="Asia/Tokyo" size="feature" />,
    ).container.textContent
    expect(text).toContain('Debut')
    expect(text).not.toMatch(/comeback/i)
  })

  it('sur sa tuile', () => {
    const group = { id: 'g', slug: 'oftheblue', artist_slug: null, name: 'oftheblue' }
    const next = {
      type: 'release',
      status: 'tentative',
      start_at: OUT_OF_THE_BLUE.start_at,
    } as const
    const tile = (isDebut: boolean) =>
      render(
        <GroupCard
          group={{ ...group, color_hex: null, image_url: null }}
          isFollowing={false}
          timeZone="Asia/Tokyo"
          nextEvent={{ ...next, isDebut }}
        />,
      ).container.textContent
    expect(tile(true)).toContain('Debut D-14')
    expect(tile(false)).toContain('Comeback D-14')
  })
})

/**
 * Le 1er janvier 2027, à moins d'un jour, Music Core était encore « à venir » : il n'avait pas
 * lieu. Un jour habituel n'est pas une annonce. On lit la ligne du calendrier.
 */
describe('une émission sans programme', () => {
  const day = '2027-01-08' // Music Bank, un vendredi, 17 h 15 à Séoul
  const rowAt = (nowIso: string, isConfirmed = false) => {
    vi.setSystemTime(nowIso)
    const [slot] = generateShowSlots({
      toIso: `${day}T15:00:00Z`,
      existing: [],
      schedule: {
        off: [{ show_title: 'M Countdown', kst_day: '2027-01-07' }],
        episodes: isConfirmed
          ? [{ show_title: 'Music Bank', kst_day: day, start_at: `${day}T07:45:00Z` }]
          : [],
      },
    })
    const text = render(<QueueRow event={slot} timeZone="Asia/Tokyo" />).container.textContent
    cleanup()
    return text
  }

  it('est à venir jusqu’à la veille au soir, puis à confirmer', () => {
    expect(rowAt('2027-01-07T11:00:00Z')).toContain('Lineup TBA')
    expect(rowAt('2027-01-07T15:30:00Z')).toContain('To be confirmed')
  })

  it('reste à venir si le diffuseur l’a confirmée, à son heure à lui', () => {
    const text = rowAt('2027-01-07T15:30:00Z', true)
    expect(text).toContain('Lineup TBA')
    expect(text).toContain('16:45 KST')
  })
})
