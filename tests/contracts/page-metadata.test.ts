import { globSync, readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { generateMetadata as artistPage } from '@/app/artists/[slug]/page'
import { generateMetadata as comebackPage } from '@/app/comeback/[slug]/page'
import { generateMetadata as clipPage } from '@/app/mv/[slug]/page'
import { getRelease, getStory } from '@/lib/comebacks/queries'
import { getEventBySlug } from '@/lib/events/community'
import { translatorFor } from '@/lib/i18n/dictionaries'
import { getMemberBySlug } from '@/lib/members/queries'

vi.mock('@/lib/i18n/server', () => ({ getT: async () => translatorFor('fr') }))
vi.mock('@/lib/members/queries', async (original) => ({
  ...(await original<object>()),
  getMemberBySlug: vi.fn(),
}))
vi.mock('@/lib/comebacks/queries', () => ({ getRelease: vi.fn(), getStory: vi.fn() }))
vi.mock('@/lib/events/community', async (original) => ({
  ...(await original<object>()),
  getEventBySlug: vi.fn(),
}))

/**
 * Partager la page d'une émission montrait la carte de l'accueil, et Facebook y menait : chaque page
 * héritait de son titre et de son adresse. `/shows`, qui déclarait les siens, avait perdu son image
 * (2027-01-02). Le layout dit tout, une fois ; une page ne donne que son titre et sa description.
 */
it('aucune page ne redéclare ce que le layout dit du partage', () => {
  const pages = globSync('src/app/**/{page,layout}.tsx').filter(
    (file) => file !== 'src/app/layout.tsx',
  )
  expect(pages.length).toBeGreaterThan(20)
  expect(
    pages.filter((file) => /\b(?:openGraph|alternates|twitter):/.test(readFileSync(file, 'utf8'))),
  ).toEqual([])
})

it('le layout laisse à chaque page son titre et son adresse', () => {
  const layout = readFileSync('src/app/layout.tsx', 'utf8')
  const [, openGraph] = /openGraph: \{([^}]*)\}/.exec(layout) ?? []
  expect(openGraph).toContain("url: './'")
  expect(openGraph).not.toMatch(/\b(?:title|description)\b/)
  expect(layout).toContain("canonical: './'")
})

// Mille pages partageaient leur titre avec une autre : le clip et le comeback, l'EP et le single du
// même nom, trois Yujin (2027-01-02).
describe('deux pages différentes n’ont pas le même titre', () => {
  const params = Promise.resolve({ slug: 'x' })
  const itzy = { name: 'ITZY', artist_slug: null, debut_date: '2019-02-12', confidence: 'known' }
  const event = { slug: 'x', start_at: '2026-10-05T09:00:00Z', singers: null, groups: itzy }

  async function titleOfYujin(group: string) {
    const member = { stage_name: 'Yujin', groups: { name: group, is_solo: false } }
    vi.mocked(getMemberBySlug).mockResolvedValue(member as never)
    return (await artistPage({ params })).title
  }
  async function titleOfClip(mv_kind: string, title: string) {
    vi.mocked(getEventBySlug).mockResolvedValue({ ...event, type: 'mv', mv_kind, title } as never)
    return (await clipPage({ params })).title
  }
  async function titleOfRelease(kind: 'single' | 'ep' | null) {
    const release = { ...event, type: 'release', status: 'confirmed', title: 'Motto' }
    const story = { notes: kind && { kind }, tracks: [], clips: [], teasers: [], videos: [] }
    vi.mocked(getRelease).mockResolvedValue(release as never)
    vi.mocked(getStory).mockResolvedValue(story as never)
    return (await comebackPage({ params })).title
  }

  it('trois Yujin, trois groupes', async () => {
    const titles = [
      await titleOfYujin('Kep1er'),
      await titleOfYujin('ZEROBASEONE'),
      await titleOfYujin('Latency'),
    ]
    expect(new Set(titles).size).toBe(3)
    expect(titles[0]).toContain('Yujin (Kep1er)')
  })

  it('« Motto » : le clip, la performance, le single et l’EP', async () => {
    const titles = [
      await titleOfClip('main', "ITZY 'Motto' M/V"),
      await titleOfClip('performance', "ITZY 'Motto' Performance Video"),
      await titleOfRelease('single'),
      await titleOfRelease('ep'),
      await titleOfRelease(null),
    ]
    expect(new Set(titles).size).toBe(5)
  })
})
