import { describe, expect, it, vi } from 'vitest'
import type { HealthContext } from './context'

vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))

const groups = vi.hoisted(() => [] as Record<string, unknown>[])
vi.mock('@/lib/supabase/public', async () => {
  const { fakeDb } = await import('../../../../tests/helpers/fake-db')
  return { createPublicClient: () => fakeDb({ groups }) }
})
vi.mock('@/lib/sources/queries', () => ({ getYoutubeFans: async () => new Map() }))

const { pageNames, whatVisitorsFind } = await import('./visitor')
const { rankGroups } = await import('@/lib/search/resolve')

describe('la page porte le nom de l’artiste', () => {
  it('le lit dans le titre, même mis en forme', () => {
    expect(pageNames('<h1 class="x"><span>AMPERS&amp;ONE</span></h1>', 'AMPERS&ONE')).toBe(true)
    expect(pageNames('<h1>STARSEED&#x27;Z</h1>', "STARSEED'Z")).toBe(true)
  })
  it('une page d’erreur n’est pas sa page', () => {
    expect(pageNames('<title>A2O LITE</title><h1>Page not found</h1>', 'A2O LITE')).toBe(false)
    expect(pageNames('', 'A2O LITE')).toBe(false)
  })
})

describe('la recherche trouve chaque artiste par son nom', () => {
  const names = [
    ['i-dle', 'i-dle'],
    ['&TEAM', 'andteam'],
    ['H//PE Princess', 'h-pe-princess'],
    ['iii', 'iii'],
    ['IRISÉ', 'irise'],
    ['A2O LITE', 'a2o-lite'],
    ['A2O SOUL', 'a2o-soul'],
    ['oftheblue', 'oftheblue'],
    ['Lee Know', 'lee-know'],
    ['V', 'v'],
    ['VVS', 'vvs'],
    ['VVUP', 'vvup'],
    ['VIVIZ', 'viviz'],
    ['VCHA', 'vcha'],
    ['Verivery', 'verivery'],
    ['∞!', 'hachi'],
  ] as const
  const all = names.map(([name, slug]) => ({ id: slug, name, slug, name_aliases: null }))

  it.each(names)('%s', (name, slug) => {
    expect(rankGroups(all, new Map(), name, 5).map((group) => group.id)).toContain(slug)
  })
})

describe('les nouveaux artistes', () => {
  it('sans clip, un groupe est signalé ; une sous-unité de tripleS, non', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      Response.json(null, { status: String(url).includes('image') ? 200 : 503 }),
    )
    const added = (name: string, part_of: string | null) => ({
      id: name,
      name,
      slug: name.toLowerCase(),
      artist_slug: null,
      name_aliases: null,
      image_url: `https://image.test/${name}`,
      debut_date: '2025-11-24',
      created_at: '2026-12-25T10:00:00Z',
      part_of,
    })
    groups.push(added('Moon', 'triples'), added('Cluez', null))
    const [check] = await whatVisitorsFind({
      groups,
      mvRows: [],
      now: new Date('2026-12-26T00:00:00Z'),
      today: '2026-12-26',
    } as unknown as HealthContext)
    expect(check.sample.filter((line) => line.includes('clip'))).toEqual([
      expect.stringContaining('Cluez'),
    ])
  })

  // Vingt fiches ouvertes d'un coup figeaient la base pour tout le monde (2026-12-27).
  it('leurs pages s’ouvrent deux par deux, pas toutes ensemble', async () => {
    let [now, most, opened] = [0, 0, 0]
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('image')) return Response.json(null)
      opened += 1
      most = Math.max(most, ++now)
      await new Promise((resolve) => setTimeout(resolve, 1))
      now -= 1
      return new Response('<h1>X</h1>')
    })
    groups.length = 0
    for (let i = 0; i < 9; i++) {
      groups.push({
        id: `g${i}`,
        name: `Groupe ${i}`,
        slug: `g${i}`,
        artist_slug: null,
        name_aliases: null,
        image_url: null,
        debut_date: null,
        created_at: '2026-12-25T10:00:00Z',
        part_of: null,
      })
    }
    await whatVisitorsFind({
      groups,
      mvRows: [],
      now: new Date('2026-12-26T00:00:00Z'),
      today: '2026-12-26',
    } as unknown as HealthContext)
    expect(opened).toBe(9)
    expect(most).toBe(2)
  })
})
