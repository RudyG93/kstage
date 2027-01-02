import { expect, it, vi } from 'vitest'
import { fakeDb } from '../../../../tests/helpers/fake-db'

const wiki = vi.hoisted(() => ({ text: '' }))
vi.mock('./client', async (original) => ({
  ...(await original<typeof import('./client')>()),
  fetchCategoryPages: async () => ({
    pages: [{ title: "BTS World Tour 'Arirang'", wikitext: wiki.text }],
    error: null,
  }),
}))
const { scrapeWikiConcerts } = await import('./concerts')

const page = (...days: string[]) => `{{Infobox tour
| artist = [[BTS]]
}}
{| class="wikitable"
! Date !! City !! Country !! Venue
${days.map((day) => `|-\n| ${day} || Melbourne || Australia || Marvel Stadium`).join('\n')}
|}`

const bts = [{ id: 'bts', name: 'BTS', name_aliases: [] }] as never

function setup() {
  const events: Record<string, unknown>[] = []
  const db = fakeDb({ events, sources: [] }, { events: { hidden: false } })
  return {
    events,
    run: () => scrapeWikiConcerts({ id: 'wiki' }, bts, db, new Date('2026-12-26T00:00:00Z')),
    shown: () => events.filter((event) => !event.hidden),
  }
}

// BTS a ajouté le 10 février à Melbourne, avant les deux soirs déjà annoncés.
it('un soir ajouté avant les autres : l’étape garde sa page de billets', async () => {
  const { events, run, shown } = setup()
  wiki.text = page('February 12, 2027', 'February 13, 2027')
  await run()
  expect(events).toHaveLength(1)
  events[0].ticket_url = 'https://www.livenation.com.au/bts'

  wiki.text = page('February 10, 2027', 'February 12, 2027', 'February 13, 2027')
  await run()
  expect(shown()).toHaveLength(1)
  expect(shown()[0]).toMatchObject({ ticket_url: 'https://www.livenation.com.au/bts' })
  expect(shown()[0].source_url).toContain('2027-02-10')
})

it('un concert ajouté à la main ou venu de KOPIS cède sa place au wiki, jamais de doublon', async () => {
  const { events, run, shown } = setup()
  const fromOthers = (id: string, day: string, source_id: string | null) => ({
    id,
    group_id: 'bts',
    type: 'concert',
    title: `${id} — Arirang`,
    start_at: `${day}T15:00:00+00:00`,
    end_at: `${day}T15:00:00+00:00`,
    source_id,
    ticket_url: `https://billets.test/${id}`,
    hidden: false,
  })
  // 15 h UTC, c'est minuit le lendemain en Corée : le 10 février et le 27 mars.
  events.push(
    fromOthers('Melbourne', '2027-02-09', 'kopis'),
    fromOthers('Hokkaido', '2027-03-26', null),
  )

  wiki.text = page('February 10, 2027', 'February 12, 2027')
  await run()
  await run()
  expect(shown().map(({ title, ticket_url }) => [title, ticket_url])).toEqual([
    ['Hokkaido — Arirang', 'https://billets.test/Hokkaido'],
    ['Melbourne — Arirang', 'https://billets.test/Melbourne'],
  ])
})

// « EVAN Fan Live 'EVERLASTING' », cinq villes, n'était à personne depuis le 30 décembre 2026.
it('la tournée d’un soliste va à sa page, et un inconnu se signale', async () => {
  const evan = [
    { id: 'evan', slug: 'evan', name: 'Evan', homes: ['ENHYPEN'], wikiPage: 'Evan (born 2001)' },
  ]
  const read = async (artist: string) => {
    wiki.text = page('February 20, 2027').replace('[[BTS]]', artist)
    const events: Record<string, unknown>[] = []
    const { strangers } = await scrapeWikiConcerts(
      { id: 'wiki' },
      evan,
      fakeDb({ events, sources: [] }),
      new Date('2027-01-01T00:00:00Z'),
    )
    return { owners: events.map(({ group_id }) => group_id), strangers }
  }
  expect(await read('[[Evan (born 2001)|Evan]]')).toEqual({ owners: ['evan'], strangers: [] })
  expect(await read('[[Yesung]]')).toEqual({ owners: [], strangers: ['Yesung'] })
})

it('la tournée d’une sous-unité : chez son groupe, sous son nom, le même soir que lui', async () => {
  const exo = [{ id: 'exo', slug: 'exo', name: 'EXO' }]
  const kept = (id: string, title: string, city: string) => ({
    id,
    group_id: 'exo',
    type: 'concert',
    title,
    city,
    start_at: '2027-02-19T15:00:00+00:00',
    end_at: '2027-02-19T15:00:00+00:00',
    source_id: null,
    hidden: false,
  })
  const events: Record<string, unknown>[] = [
    kept('groupe', 'Seoul — EXhOrizon', 'Seoul'),
    kept('main', 'Melbourne — Silent City', 'Melbourne'),
  ]
  const groups = [
    { id: 'kase', name: 'EXO-KASE', name_aliases: [], wiki_page: 'EXO-KASE', part_of: 'exo' },
  ]
  wiki.text = page('February 20, 2027').replace('[[BTS]]', '[[EXO-KASE]]')
  const db = fakeDb({ events, groups, sources: [] }, { events: { hidden: false } })
  await scrapeWikiConcerts({ id: 'wiki' }, exo, db, new Date('2027-01-01T00:00:00Z'))
  expect(events.filter(({ hidden }) => !hidden).map(({ title }) => title)).toEqual([
    'Seoul — EXhOrizon',
    'Melbourne — Arirang (EXO-KASE)',
  ])
})
