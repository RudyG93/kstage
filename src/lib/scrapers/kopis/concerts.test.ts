import { beforeEach, expect, it, vi } from 'vitest'
import { fakeDb, type Row } from '../../../../tests/helpers/fake-db'
import { scrapeKopis } from './concerts'

const NOW = new Date('2026-12-28T03:00:00Z')
type Listed = { id: string; title: string; from: string; to: string; area?: string }

const listXml = (shows: Listed[]) =>
  `<?xml version="1.0" encoding="UTF-8"?><dbs>${shows
    .map(
      ({ id, title, from, to, area = '서울특별시' }) =>
        `<db><mt20id>${id}</mt20id><prfnm>${title.replaceAll('&', '&amp;')}</prfnm><prfpdfrom>${from}</prfpdfrom><prfpdto>${to}</prfpdto><fcltynm>올림픽공원</fcltynm><area>${area}</area></db>`,
    )
    .join('')}</dbs>`
const detailXml = (id: string) =>
  `<dbs><db><mt20id>${id}</mt20id><fcltynm>올림픽공원 (KSPO DOME(체조경기장))</fcltynm><prfcast> </prfcast><relates><relate><relatenm>멜론티켓</relatenm><relateurl>https://ticket.melon.com/performance/index.htm?prodId=${id}</relateurl></relate></relates></db></dbs>`

const ATEEZ: Listed = {
  id: 'PF308031',
  title: 'ATEEZ WORLD TOUR: ZERO TO ALL [서울]',
  from: '2027.01.22',
  to: '2027.01.24',
}

let shows: Listed[]
beforeEach(() => {
  shows = [ATEEZ]
  vi.stubGlobal('setTimeout', (run: () => void) => run())
  vi.stubGlobal('fetch', async (url: string) => {
    const id = /pblprfr\/(\w+)/.exec(url)?.[1]
    return new Response(id ? detailXml(id) : listXml(shows))
  })
})

function setup(known: Row[] = []) {
  const events = known
  const groups = ['ATEEZ', 'YOUNITE'].map((name) => ({
    id: name,
    name,
    is_solo: false,
    members: [],
  }))
  const db = fakeDb(
    { events, groups, sources: [{ id: 'kopis', type: 'kopis' }] },
    { events: { hidden: false } },
  )
  return { events, run: () => scrapeKopis(db, 'clé', NOW) }
}

it('ajoute le concert une seule fois, avec sa salle et ses billets', async () => {
  const { events, run } = setup()
  expect(await run()).toMatchObject({ matched: 1, inserted: ['Seoul — ZERO TO ALL'] })
  expect(await run()).toMatchObject({ inserted: [], updated: 0, hidden: 0 })
  expect(events).toHaveLength(1)
  expect(events[0]).toMatchObject({
    venue: 'KSPO Dome',
    city: 'Seoul',
    country: 'South Korea',
    // Minuit en Corée, le 22 et le 24.
    start_at: '2027-01-21T15:00:00.000Z',
    end_at: '2027-01-23T15:00:00.000Z',
    ticket_url: 'https://tkglobal.melon.com/performance/index.htm?prodId=PF308031&langCd=EN',
  })
})

it('un concert déjà connu garde ses dates et reçoit ses billets', async () => {
  const fromWiki = {
    id: 'wiki-1',
    group_id: 'ATEEZ',
    type: 'concert',
    title: 'Seoul — Zero to All',
    source_id: 'wiki',
    start_at: '2027-01-20T15:00:00.000Z',
    end_at: '2027-01-23T15:00:00.000Z',
    country: 'South Korea',
    ticket_url: null,
    hidden: false,
  }
  const { events, run } = setup([fromWiki])
  expect(await run()).toMatchObject({ inserted: [], tickets: ['Seoul — Zero to All'] })
  expect(events).toHaveLength(1)
  expect(events[0]).toMatchObject({ start_at: '2027-01-20T15:00:00.000Z' })
  expect(events[0].ticket_url).toContain('tkglobal.melon.com')
})

it('annulé : masqué. Retiré par Rudy : il ne revient pas', async () => {
  const { events, run } = setup()
  await run()
  shows = [{ ...ATEEZ, id: 'PF1', title: '김장훈 콘서트' }]
  expect(await run()).toMatchObject({ hidden: 1 })
  shows = [ATEEZ]
  await run()
  expect(events).toHaveLength(1)
  expect(events[0]).toMatchObject({ hidden: true })
})

it('ni les concerts joués au Japon, ni les séries de deux ans', async () => {
  shows = [
    { ...ATEEZ, title: 'YOUNITE: CONNECTING FLIGHT [일본 치바현]', area: '' },
    { ...ATEEZ, id: 'PF2', to: '2028.01.24' },
  ]
  expect(await setup().run()).toMatchObject({ matched: 0, inserted: [] })
})

it('une clé refusée ou une liste vide arrêtent tout, sans rien masquer ni citer la clé', async () => {
  const { events, run } = setup()
  await run()
  shows = []
  await expect(run()).rejects.toThrow('aucun concert')
  vi.stubGlobal(
    'fetch',
    async () =>
      new Response(
        '<dbs><db><returncode>02</returncode><errmsg>SERVICE KEY IS NOT REGISTERED ERROR</errmsg></db></dbs>',
      ),
  )
  const refusal = await run().catch((e: Error) => e.message)
  expect(refusal).toContain('SERVICE KEY IS NOT REGISTERED')
  expect(refusal).not.toContain('clé=')
  expect(events[0]).toMatchObject({ hidden: false })
})

it('une réponse en erreur est redemandée : le passage du jour n’est pas perdu', async () => {
  const answer = globalThis.fetch
  let refusals = 2
  vi.stubGlobal('fetch', async (url: string) =>
    refusals-- > 0 ? new Response('', { status: 400 }) : answer(url),
  )
  expect(await setup().run()).toMatchObject({ inserted: ['Seoul — ZERO TO ALL'], unread: [] })
})

it('une fiche muette : son concert reste affiché, et le journal la nomme', async () => {
  const { events, run } = setup()
  await run()
  const answer = globalThis.fetch
  vi.stubGlobal('fetch', async (url: string) =>
    url.includes(ATEEZ.id) ? new Response('', { status: 400 }) : answer(url),
  )
  expect(await run()).toMatchObject({ matched: 0, hidden: 0, unread: [ATEEZ.title] })
  expect(events[0]).toMatchObject({ hidden: false })
})

it('KOPIS en panne : l’erreur dit ce qu’on demandait, jamais la clé', async () => {
  vi.stubGlobal('fetch', async () => new Response('', { status: 400 }))
  const failure = await setup()
    .run()
    .catch((e: Error) => e.message)
  expect(failure).toBe('KOPIS répond 400 (liste du 20261228 au 20270127, page 1)')
})
