import { describe, expect, it } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { addressTitle, refreshReleasePages } from './release-pages'

const wiki = (name: string, artist: string, day: string) => ({
  title: name,
  wikitext: `{{Infobox single
| name     = ${name}
| artist   = [[${artist}]]
| released = ${day}
}}
==Track list==
#"${name}" - 3:00
#"${name} (Inst.)" - 3:00
==Video links==
* [https://www.youtube.com/watch?v=aaaaaaaaaaa Music video]
* [https://www.youtube.com/watch?v=bbbbbbbbbbb Teaser]`,
})
const group = (id: string, slug: string, name: string) => ({
  id,
  slug,
  name,
  name_aliases: null,
  wiki_page: null,
  members: [],
})
const groups = [group('iu', 'iu', 'IU'), group('beg', 'begritz', 'BEGRITZ')]
const release = (id: string, group: (typeof groups)[number], title: string, start_at: string) => ({
  id,
  group_id: group.id,
  groups: group,
  title,
  start_at,
  type: 'release',
  status: 'tentative',
  hidden: false,
  slug: null as string | null,
  source_url: null as string | null,
  apple_music_id: null,
  apple_music_world_id: null,
})

const url = (page: string) => `https://kpop.fandom.com/wiki/${page}`

describe('refreshReleasePages', () => {
  let citedClips: Record<string, unknown[]> = {}
  const run = async (
    more: ReturnType<typeof wiki>[] = [],
    ours: ReturnType<typeof release>[] = [],
  ) => {
    const tables = {
      groups,
      sources: [{ id: 'wiki', type: 'kpop_wiki' }],
      members: [],
      apple_albums: [],
      release_pages: [] as Record<string, unknown>[],
      events: [
        release('a', groups[0], 'Unknown Person', '2027-01-04T09:00:00Z'),
        release('b', groups[1], 'BEGRITZ debut', '2026-11-26T15:00:00Z'),
        // Déjà prise par un clip : la sortie ne peut pas avoir la même.
        {
          ...release('c', groups[0], 'IU MV', '2026-01-01'),
          type: 'mv',
          slug: 'iu-unknown-person',
        },
        {
          ...release('d', groups[0], 'Inkigayo', '2026-12-20'),
          type: 'music_show',
          stage_url: 'https://www.youtube.com/watch?v=ccccccccccc',
          stage_title: null as string | null,
        },
        ...ours,
      ],
    }
    const result = await refreshReleasePages(fakeDb(tables), 'clé', new Date('2026-12-29'), {
      read: async () => ({
        pages: [
          wiki('Unknown Person', 'IU', 'January 4, 2027'),
          wiki('Back Do', 'BEGRITZ', 'November 27, 2026'),
          ...more,
        ],
        error: null,
      }),
      ask: async (ids) => ({
        snippets: new Map(
          ids
            .filter((id) => id !== 'bbbbbbbbbbb')
            .map((id) => [id, { title: `titre ${id}`, publishedAt: '2026-12-20T00:00:00Z' }]),
        ),
        units: 1,
      }),
      addClips: async (_db, _key, cited) => {
        citedClips = Object.fromEntries([...cited].map(([id, clips]) => [id, [...clips]]))
        return { count: 1, units: 2 }
      },
    })
    return { tables, result }
  }

  it('range titres et vidéos, sans celle que YouTube ne connaît plus', async () => {
    const { tables, result } = await run()
    expect(result.added).toHaveLength(2)
    expect(tables.release_pages[0]).toMatchObject({
      event_id: 'a',
      wiki_page: 'Unknown Person',
      kind: 'single',
      videos: [{ id: 'aaaaaaaaaaa', label: 'Music video', published_at: '2026-12-20T00:00:00Z' }],
    })
  })

  it('retient le titre de la vidéo d’un passage', async () => {
    const { tables, result } = await run()
    expect(tables.events[3]).toMatchObject({ stage_title: 'titre ccccccccccc' })
    expect([result.stages, result.units]).toEqual([1, 4])
  })

  it('cherche les clips que cite le wiki, et rien que les clips', async () => {
    const { result } = await run()
    expect(citedClips).toEqual({ iu: [['aaaaaaaaaaa', 'alone']], beg: [['aaaaaaaaaaa', 'alone']] })
    expect(result.clips).toBe(1)
  })

  // « On My Way » de Jihyo, « ALL IN » d'ITZY : sortis sans annonce, ils n'entraient jamais.
  it('fait entrer une sortie que personne n’avait annoncée, avec sa page et son adresse', async () => {
    const { tables, result } = await run([wiki('Surprise', 'IU', 'December 28, 2026')])
    const added = tables.events.find(({ title }) => title === 'Surprise')
    expect(result.inserted).toEqual(['IU : Surprise'])
    expect(added).toMatchObject({
      group_id: 'iu',
      source_id: 'wiki',
      source_url: 'https://kpop.fandom.com/wiki/Surprise',
      type: 'release',
      status: 'tentative',
      start_at: '2026-12-27T15:00:00.000Z',
    })
    expect(tables.release_pages.map((row) => row.event_id)).toContain(added?.id)
  })

  it('suit le wiki quand il change le jour d’une sortie qu’il a donnée, et celle-là seulement', async () => {
    const pages = [
      wiki('Moved', 'IU', 'December 28, 2026'),
      wiki('Hidden', 'IU', 'December 10, 2026'),
      wiki('Elsewhere', 'IU', 'December 19, 2026'),
    ]
    const ours = [
      { ...release('m', groups[0], 'Moved', '2026-12-25T15:00:00Z'), source_url: url('Moved') },
      {
        ...release('h', groups[0], 'Hidden', '2026-12-09T15:00:00Z'),
        source_url: url('Hidden'),
        hidden: true,
      },
      release('o', groups[0], 'Elsewhere', '2026-12-17T15:00:00Z'),
    ]
    const { tables, result } = await run(pages, ours)
    expect(result.moved).toEqual(['IU : Moved → 2026-12-28'])
    expect(tables.events.find(({ id }) => id === 'm')?.start_at).toBe('2026-12-27T15:00:00.000Z')
    // Celle-ci vient d'une autre source, qui la date de la veille : elle ne bouge pas.
    expect(tables.events.find(({ id }) => id === 'o')?.start_at).toBe('2026-12-17T15:00:00Z')
    // Masquée à la main : elle ne revient pas.
    expect(result.inserted).toEqual([])
    expect(tables.release_pages.map((row) => row.event_id)).not.toContain('h')
  })

  it('donne son vrai nom au disque d’un membre, sans perdre le sien', async () => {
    const { tables } = await run(
      [wiki('Gleam Hour', 'Wendy (BEGRITZ)', 'December 20, 2026')],
      [release('w', groups[1], 'Wendy – 4th Mini Album', '2026-12-20T09:00:00Z')],
    )
    expect(tables.events.find(({ id }) => id === 'w')?.title).toBe('Wendy – Gleam Hour')
  })

  it('donne son vrai nom à un début, et une adresse libre à chacune', async () => {
    const { tables } = await run()
    expect(tables.events.slice(0, 3).map(({ title, slug }) => [title, slug])).toEqual([
      ['Unknown Person', 'iu-unknown-person-2'],
      ['Back Do', 'begritz-back-do'],
      ['IU MV', 'iu-unknown-person'],
    ])
  })
})

it('une sortie sans lettres latines prend le nom de la page du wiki', () => {
  const pentagon = 'PENTAGON 10th Anniversary Single – 겁쟁이 (2026)'
  expect(addressTitle(pentagon, 'PENTAGON', 'Coward (PENTAGON)')).toBe('Coward')
  expect(addressTitle(pentagon, 'PENTAGON')).toBe('')
  expect(addressTitle('IU – Blueming (2026)', 'IU', 'Blueming (single)')).toBe('Blueming')
})
