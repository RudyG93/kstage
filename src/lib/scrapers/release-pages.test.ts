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
const groups = [
  { id: 'iu', slug: 'iu', name: 'IU', name_aliases: null, wiki_page: null, part_of: null },
  { id: 'beg', slug: 'begritz', name: 'BEGRITZ', name_aliases: null, wiki_page: null },
]
const release = (id: string, group: (typeof groups)[number], title: string, start_at: string) => ({
  id,
  group_id: group.id,
  groups: group,
  title,
  start_at,
  type: 'release',
  hidden: false,
  slug: null as string | null,
  source_url: null,
  apple_music_id: null,
  apple_music_world_id: null,
})

describe('refreshReleasePages', () => {
  const run = async () => {
    const tables = {
      groups,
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
      ],
    }
    const result = await refreshReleasePages(fakeDb(tables), 'clé', new Date('2026-12-29'), {
      read: async () => ({
        pages: [
          wiki('Unknown Person', 'IU', 'January 4, 2027'),
          wiki('Back Do', 'BEGRITZ', 'November 27, 2026'),
        ],
        error: null,
      }),
      askDates: async () => ({
        dates: new Map([['aaaaaaaaaaa', '2026-12-20T00:00:00Z']]),
        units: 1,
      }),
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

  it('donne son vrai nom à un début, et une adresse libre à chacune', async () => {
    const { tables } = await run()
    expect(tables.events.map(({ title, slug }) => [title, slug])).toEqual([
      ['Unknown Person', 'iu-unknown-person-2'],
      ['Back Do', 'begritz-back-do'],
      ['IU MV', 'iu-unknown-person'],
    ])
  })
})

it('une sortie sans lettres latines prend l’adresse du wiki', () => {
  const title = '青春同盟'
  const source_url = 'https://kpop.fandom.com/wiki/Seishun_Doumei'
  expect(addressTitle({ title, source_url }, 'ALPHA DRIVE ONE')).toBe('Seishun Doumei')
  expect(addressTitle({ title, source_url: null }, 'ALPHA DRIVE ONE')).toBe('')
  expect(addressTitle({ title: 'IU – Blueming (2026)', source_url }, 'IU')).toBe('Blueming')
})
