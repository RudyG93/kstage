import { describe, expect, it, vi } from 'vitest'

vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))

const { pageNames } = await import('./visitor')
const { rankGroups } = await import('@/lib/search/queries')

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
  ] as const
  const groups = names.map(([name, slug]) => ({ id: slug, name, slug, name_aliases: null }))

  it.each(names)('%s', (name, slug) => {
    expect(rankGroups(groups, new Map(), name, 5).map((group) => group.id)).toContain(slug)
  })
})
