import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeDb } from '../../../../tests/helpers/fake-db'
import { fetchPagesUsing } from './client'
import { discsOfArtist, parseDiscPage, refreshWikiDiscs, type WikiArtist } from './disc-pages'

// De vraies pages, relevées le 2026-12-28 et raccourcies.
const DYNAMITE = {
  title: 'Dynamite (BTS)',
  wikitext: `{{Infobox single
| name        = Dynamite
| artist      = [[BTS]]
| released    = August 21, 2020<br>August 24, 2020 {{small|(Extended)}}
| services    = '''Day:'''<br>{{Apple Music|1597024421}}{{Melon|10479150}}{{Spotify|1Yo63a5AzPMyHiYMKYIrld}}<br>'''Night:'''<br>{{Bugs|20350017}}{{Spotify|7cvsViO3Tg4w5ixs5Aq7mS}}
}}`,
}
const D_DAY = {
  title: 'D-Day',
  wikitext: `{{Infobox album
| name     = D-Day
| type     = Studio
| artist   = [[Suga (BTS)|Agust D]]
| released = April 21, 2023
| services = {{Apple Music|d-day/1677000000}}{{Spotify|446ROKmKfpEwkbi2SjELVX}}
}}`,
}
const page = (title: string, artist: string, spotify: string, apple = '') => ({
  title,
  wikitext: `{{Infobox album\n| name = ${title}\n| type = Mini\n| artist = ${artist}\n| released = May 1, 2024\n| services = ${apple}{{Spotify|${spotify}}}\n}}`,
})
const id = (letter: string) => letter.repeat(22)

const artist = (over: Partial<WikiArtist>): WikiArtist => ({
  id: 'x',
  names: ['Jimin'],
  wikiPage: null,
  homes: [],
  members: [],
  albumIds: new Set(),
  ...over,
})

describe('une page de disque', () => {
  it('laisse de côté une adresse que Spotify dit introuvable', () => {
    expect(parseDiscPage(page('Closer', '[[Gehlee]]', '1OfZxFJgP1iSUivDRJRzr7'))).toEqual([])
    expect(parseDiscPage(page('Closer', '[[Gehlee]]', id('a')))).toHaveLength(1)
  })

  it('donne une adresse par version, avec son numéro Apple Music', () => {
    expect(parseDiscPage(DYNAMITE)).toEqual([
      {
        artists: ['BTS'],
        title: 'Dynamite',
        kind: 'single',
        released_on: '2020-08-21',
        spotify_id: '1Yo63a5AzPMyHiYMKYIrld',
        apple_music_id: 1597024421,
      },
      {
        artists: ['BTS'],
        title: 'Dynamite (Night)',
        kind: 'single',
        released_on: '2020-08-21',
        spotify_id: '7cvsViO3Tg4w5ixs5Aq7mS',
        apple_music_id: null,
      },
    ])
    expect(parseDiscPage(D_DAY)).toMatchObject([
      { kind: 'album', artists: ['Suga (BTS)'], apple_music_id: 1677000000 },
    ])
  })

  it('sans jour précis ou sans artiste, ne donne rien', () => {
    const { title, wikitext } = page('Soon', '[[BTS]]', id('a'))
    expect(parseDiscPage({ title, wikitext: wikitext.replace('May 1, 2024', 'May 2024') })).toEqual(
      [],
    )
    expect(parseDiscPage({ title, wikitext: wikitext.replace('[[BTS]]', '') })).toEqual([])
  })
})

describe('à qui est ce disque', () => {
  const discs = [
    page('Hopin', '[[Jimin (15&)|Jimin]]', id('a')),
    page('Face', '[[Jimin (BTS)|Jimin]]', id('b')),
    page('Muse', '[[Park Ji-min]]', id('c'), '{{Apple Music|42}}'),
  ].flatMap(parseDiscPage)
  const titles = (over: Partial<WikiArtist>) =>
    discsOfArtist(artist(over), discs).map(({ title }) => title)

  it('à celui de son groupe, jamais à un homonyme', () => {
    expect(titles({ homes: ['BTS'] })).toEqual(['Face'])
    expect(titles({})).toEqual([])
    expect(titles({ wikiPage: 'Jimin (15&)' })).toEqual(['Hopin'])
  })

  it('un numéro Apple Music en commun suffit, sous n’importe quel nom', () => {
    expect(titles({ albumIds: new Set([42]) })).toEqual(['Muse'])
  })
})

describe('le relevé quotidien', () => {
  afterEach(() => vi.unstubAllGlobals())

  const db = (saved: string[] = []) => {
    const tables = {
      groups: [
        { id: 'jimin', name: 'Jimin', name_aliases: null, wiki_page: null, members: [] },
        { id: 'bts', name: 'BTS', name_aliases: null, wiki_page: null, members: [] },
      ],
      members: [
        {
          id: 'solo',
          group_id: 'jimin',
          canonical_id: null,
          groups: { name: 'Jimin', is_solo: true },
        },
        {
          id: 'member',
          group_id: 'bts',
          canonical_id: 'solo',
          groups: { name: 'BTS', is_solo: false },
        },
      ],
      apple_albums: [],
      wiki_discs: saved.map((spotify_id) => ({ group_id: 'bts', spotify_id })),
    }
    return { tables, client: fakeDb(tables) }
  }
  const pages = [DYNAMITE, page('Face', '[[Jimin (BTS)|Jimin]]', id('b'))]
  const kept = ({ tables }: ReturnType<typeof db>) =>
    tables.wiki_discs.map((d) => d.spotify_id).sort()

  it('range chaque disque chez son artiste, et retire une adresse disparue', async () => {
    const base = db([id('z')])
    const result = await refreshWikiDiscs(base.client, async () => ({ pages, error: null }))
    expect(result).toMatchObject({ pages: 2, discs: 3, removed: 1, error: null })
    expect(result.added).toContain('Jimin : Face')
    expect(kept(base)).toEqual(['1Yo63a5AzPMyHiYMKYIrld', '7cvsViO3Tg4w5ixs5Aq7mS', id('b')].sort())
  })

  it('une panne du wiki n’efface rien', async () => {
    const saved = [id('v'), id('w')]
    for (const answer of [
      { pages: [], error: null },
      { pages: pages.slice(1), error: 'HTTP 503' },
    ]) {
      const base = db(saved)
      await refreshWikiDiscs(base.client, async () => answer)
      expect(kept(base)).toEqual(expect.arrayContaining(saved))
    }
  })

  it('lit toutes les pages, même quand une réponse arrive en deux fois', async () => {
    const answers = [
      {
        continue: { rvcontinue: '2', continue: '||' },
        query: {
          pages: [
            { title: 'A', revisions: [{ slots: { main: { content: 'a' } } }] },
            { title: 'B' },
          ],
        },
      },
      {
        continue: { geicontinue: '3', continue: '-||' },
        query: {
          pages: [
            { title: 'A' },
            { title: 'B', revisions: [{ slots: { main: { content: 'b' } } }] },
          ],
        },
      },
      { query: { pages: [{ title: 'C', revisions: [{ slots: { main: { content: 'c' } } }] }] } },
    ]
    const asked: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url)
      return Response.json(answers[asked.length - 1])
    })
    expect(await fetchPagesUsing('Spotify', 100)).toEqual({
      pages: [
        { title: 'A', wikitext: 'a' },
        { title: 'B', wikitext: 'b' },
        { title: 'C', wikitext: 'c' },
      ],
      error: null,
    })
    expect(asked[2]).toContain('geicontinue=3')
  })
})
