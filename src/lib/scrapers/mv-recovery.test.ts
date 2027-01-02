import { afterEach, describe, it, expect, vi } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { recoverMvsFromFandom } from './mv-recovery'

// Jimin n'avait aucun clip sur le site : le robot lisait la page « Jimin », qui ne
// fait qu'orienter vers ses homonymes, et concluait qu'il n'y avait rien.
describe('la page d’un soliste', () => {
  afterEach(() => vi.unstubAllGlobals())

  const WIKI: Record<string, string> = {
    Jimin: '{{Disambig|artist}}\n* [[Jimin (15&)]]\n* [[Jimin (BTS)]]',
    'Jimin (15&)': "==Discography==\n* [[Hopin']]",
    'Jimin (BTS)': '==Discography==\n* [[Face (Jimin)]]',
    'Face (Jimin)': '[https://www.youtube.com/watch?v=nM0xDI5R50E Like Crazy]',
  }
  const asked: string[] = []
  const stubWiki = () => {
    asked.length = 0
    vi.stubGlobal('fetch', async (address: string) => {
      const query = new URL(address).searchParams
      const titles = query.get('titles')?.split('|') ?? []
      asked.push(...titles)
      if (titles.length > 0)
        return Response.json({
          query: {
            pages: titles.map((title) =>
              WIKI[title]
                ? { title, revisions: [{ slots: { main: { content: WIKI[title] } } }] }
                : { title, missing: true },
            ),
          },
        })
      if (query.get('list') === 'prefixsearch')
        return Response.json({
          query: {
            prefixsearch: ['Jimin (15&)', 'Jimin (BTS)', 'Jimin (singer)'].map((title) => ({
              title,
            })),
          },
        })
      return Response.json({})
    })
  }
  const db = (group: Record<string, unknown>) =>
    fakeDb({
      groups: [
        { id: 'solo', slug: 'jimin', name: 'Jimin', wiki_page: null, is_solo: true, ...group },
      ],
      members: [
        { id: 'jimin-solo', group_id: 'solo', canonical_id: null },
        { id: 'jimin-bts', group_id: 'bts', canonical_id: 'jimin-solo', groups: { name: 'BTS' } },
      ],
    })

  it('est celle de son groupe, jamais celle d’un homonyme', async () => {
    stubWiki()
    const result = await recoverMvsFromFandom(db({}), 'solo', 'clé')
    expect(result).toMatchObject({
      page: 'Jimin (BTS)',
      reason: 'vidéos indisponibles',
      scanned: 1,
    })
    expect(asked).not.toContain('Jimin (15&)')
  })

  it('sans groupe connu, une page d’homonymes ne vaut rien, sauf adresse donnée', async () => {
    stubWiki()
    const alone = await recoverMvsFromFandom(db({ id: 'x' }), 'x', 'clé')
    expect(alone.reason).toBe('page fandom introuvable')
    const told = await recoverMvsFromFandom(db({ id: 'x', wiki_page: 'Jimin (BTS)' }), 'x', 'clé')
    expect(told.page).toBe('Jimin (BTS)')
  })

  // « Taeyeon » mène à neuf personnes, et son groupe n'est pas chez nous : jamais lue (2027-01-01).
  it('à défaut de groupe, c’est celle du même compte ou de la même naissance', async () => {
    WIKI['Jimin (singer)'] =
      '{{Infobox\n| birth_date = {{Birth date and age|1991|1|8}}\n| sns = {{Instagram|jiminbaby_18}}\n}}\n==Discography==\n* [[Hey]]'
    stubWiki()
    const solo = (birthday: string | null, instagram?: string) =>
      fakeDb({
        groups: [
          {
            id: 'x',
            slug: 'x',
            name: 'Jimin',
            wiki_page: null,
            is_solo: true,
            links: { instagram },
          },
        ],
        members: [{ id: 'x-solo', group_id: 'x', birthday, real_name: 'Shin Jimin' }],
      })
    const born = solo('1991-01-08')
    expect((await recoverMvsFromFandom(born, 'x', 'clé')).page).toBe('Jimin (singer)')
    // Son adresse est gardée : les robots des disques et des sorties s'en servent.
    const { data } = await born.from('groups').select('wiki_page')
    expect(data?.[0].wiki_page).toBe('Jimin (singer)')

    const known = solo(null, 'https://www.instagram.com/Jiminbaby_18/')
    expect((await recoverMvsFromFandom(known, 'x', 'clé')).page).toBe('Jimin (singer)')
    expect((await recoverMvsFromFandom(solo('1995-10-13'), 'x', 'clé')).page).toBeNull()
  })

  // « 박재범, 기린 - 'CITY BREEZE' » n'était à personne, et KOPIS dit « 이지은 » pour IU.
  it('donne son nom coréen et son nom de naissance, s’ils manquent', async () => {
    WIKI.IU =
      "{{Infobox person\n| birth_name = Lee Ji-eun (이지은)\n}}\n'''IU''' (아이유) is a singer."
    WIKI.BIBI =
      "{{Infobox person\n| birth_name = Kim Hyeong-seo\n}}\n'''BIBI''' (비비) is a singer."
    stubWiki()
    const solo = (id: string) => ({ slug: id, name: id, wiki_page: null, is_solo: true, id })
    const base = fakeDb({
      groups: [
        { ...solo('IU'), name_aliases: [] },
        { ...solo('BIBI'), name_aliases: ['nakedbibi'] },
        { ...solo('ViVi'), name_aliases: ['비비'] },
      ],
      members: [
        { id: 'iu', group_id: 'IU', real_name: null, canonical_id: null },
        { id: 'bibi', group_id: 'BIBI', real_name: 'Kim Hyungseo', canonical_id: null },
      ],
    })
    await recoverMvsFromFandom(base, 'IU', 'clé')
    await recoverMvsFromFandom(base, 'BIBI', 'clé')
    const { data: groups } = await base.from('groups').select('id, name_aliases')
    expect(groups?.map((group) => group.name_aliases)).toEqual([
      ['아이유'],
      ['nakedbibi'],
      ['비비'],
    ])
    const { data: members } = await base.from('members').select('real_name')
    expect(members?.map((member) => member.real_name)).toEqual(['Lee Ji-eun', 'Kim Hyungseo'])
  })

  it('rend au jour de son disque un clip republié des années après', async () => {
    WIKI['Face (Jimin)'] =
      '{{Infobox single\n| name = Like Crazy\n| artist = [[Jimin (BTS)|Jimin]]\n| released = March 24, 2023\n}}\n== Video links ==\n* [https://www.youtube.com/watch?v=nM0xDI5R50E Music video]'
    stubWiki()
    const wiki = globalThis.fetch
    vi.stubGlobal('fetch', async (address: string) =>
      address.includes('googleapis.com')
        ? Response.json({
            items: [
              { id: 'nM0xDI5R50E', snippet: { title: 'Jimin vlog', publishedAt: '2026-01-05' } },
            ],
          })
        : wiki(address),
    )
    const clip = (video: string) => ({
      id: video,
      title: video,
      group_id: 'solo',
      type: 'mv',
      start_at: '2026-01-05T09:00:00+00:00',
      source_url: `https://www.youtube.com/watch?v=${video}`,
    })
    const events = [clip('nM0xDI5R50E'), clip('autrevideo0')]
    const base = fakeDb({
      groups: [
        { id: 'solo', slug: 'jimin', name: 'Jimin', wiki_page: 'Jimin (BTS)', is_solo: true },
      ],
      members: [
        {
          id: 'jimin-solo',
          group_id: 'solo',
          canonical_id: null,
          groups: { name: 'Jimin', is_solo: true },
        },
      ],
      events,
    })
    const { redated } = await recoverMvsFromFandom(base, 'solo', 'clé')
    expect(redated).toEqual(['nM0xDI5R50E : 2026-01-05 → 2023-03-24'])
    expect(events.map(({ start_at }) => start_at)).toEqual([
      '2023-03-24T09:00:00.000Z',
      '2026-01-05T09:00:00+00:00',
    ])
  })
})

describe('les sous-unités d’un groupe', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('donnent leurs clips à leur groupe, que leur titre ne nomme pas', async () => {
    const disc = (artist: string, day: string, id: string) =>
      `{{Infobox single\n| name = X\n| artist = [[${artist}]]\n| released = ${day}\n}}\n== Video links ==\n* [https://www.youtube.com/watch?v=${id} Music video]`
    const wiki: Record<string, string> = {
      'After School': '==Discography==\n* [[First Love]]',
      'First Love': disc('After School', 'June 13, 2013', 'firstlove00'),
      'Orange Caramel': '==Discography==\n* [[Catallena]]',
      Catallena: disc('Orange Caramel', 'March 12, 2014', 'catallena00'),
      // D'un autre groupe : pas lue.
      BSS: '==Discography==\n* [[Second Wind]]',
    }
    const titles: Record<string, string> = {
      firstlove00: '[MV] After School(애프터스쿨) _ First Love(첫사랑)',
      catallena00: '[MV] Orange Caramel(오렌지캬라멜) _ Catallena(까탈레나)',
    }
    const read: string[] = []
    vi.stubGlobal('fetch', async (address: string) => {
      const query = new URL(address).searchParams
      if (address.includes('googleapis.com'))
        return Response.json({
          items: (query.get('id') ?? '').split(',').map((id) => ({
            id,
            snippet: { title: titles[id], publishedAt: '2014-03-12T03:00:00Z' },
            contentDetails: { duration: 'PT3M30S' },
            status: { embeddable: true },
          })),
        })
      const asked = query.get('titles')?.split('|') ?? []
      read.push(...asked)
      return Response.json({
        query: {
          pages: asked.map((title) => ({
            title,
            revisions: [{ slots: { main: { content: wiki[title] ?? '' } } }],
          })),
        },
      })
    })
    const group = (id: string, name: string, over = {}) => ({
      id,
      slug: id,
      name,
      name_aliases: [],
      wiki_page: name,
      is_solo: false,
      part_of: null,
      ...over,
    })
    const tables = {
      groups: [
        group('as', 'After School'),
        group('oc', 'Orange Caramel', { part_of: 'as' }),
        group('bss', 'BSS', { part_of: 'svt' }),
      ],
      members: [],
      sources: [],
      events: [] as Record<string, unknown>[],
    }
    const { inserted, refused } = await recoverMvsFromFandom(fakeDb(tables), 'as', 'clé')
    expect({ inserted, refused }).toEqual({ inserted: 2, refused: [] })
    expect(tables.events.map(({ group_id, title }) => [group_id, title])).toEqual([
      ['as', titles.firstlove00],
      ['as', titles.catallena00],
    ])
    expect(read).not.toContain('BSS')
  })
})
