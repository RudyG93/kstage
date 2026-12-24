import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ServiceClient } from '@/lib/supabase/service'
import { findFirstImage } from './first-image'

type Row = Record<string, unknown>

/** Base minimale en mémoire : `select().eq().single()` et `update().eq()`. */
function fakeDb(tables: Record<string, Row[]>) {
  const from = (table: string) => {
    let rows = tables[table] ?? []
    let patch: Row | null = null
    const query = {
      select: () => query,
      update: (values: Row) => ((patch = values), query),
      eq: (column: string, value: unknown) => (
        (rows = rows.filter((r) => r[column] === value)),
        query
      ),
      not: (column: string) => ((rows = rows.filter((r) => r[column] != null)), query),
      single: async () => ({ data: rows[0] ?? null }),
      maybeSingle: async () => ({ data: rows[0] ?? null }),
      then: (resolve: (result: { data: Row[]; error: null }) => void) => {
        if (patch) rows.forEach((row) => Object.assign(row, patch))
        resolve({ data: rows, error: null })
      },
    }
    return query
  }
  return { from } as unknown as ServiceClient
}

const group = (over: Row = {}) => ({
  id: 'g',
  name: 'A2O SOUL',
  name_aliases: [],
  image_url: null,
  is_solo: false,
  links: {},
  ...over,
})
const channel = (title: string) =>
  vi.stubGlobal('fetch', async () =>
    Response.json({
      items: [{ snippet: { title, thumbnails: { high: { url: 'https://yt3.ggpht.com/a' } } } }],
    }),
  )
afterEach(() => vi.unstubAllGlobals())

describe('findFirstImage', () => {
  it('un groupe prend l’avatar de sa propre chaîne', async () => {
    channel('A2O SOUL')
    const groups = [group()]
    const sources = [{ group_id: 'g', type: 'youtube_api', channel_id: 'UC1' }]
    expect(await findFirstImage(fakeDb({ groups, sources }), 'g', 'clé')).toBe(true)
    expect(groups[0].image_url).toBe('https://yt3.ggpht.com/a')
  })

  it('jamais celui d’un label : BESTie n’est pas 1theK', async () => {
    channel('1theK (원더케이)')
    const groups = [group({ name: 'BESTie' })]
    const sources = [{ group_id: 'g', type: 'youtube_api', channel_id: 'UC1' }]
    expect(await findFirstImage(fakeDb({ groups, sources }), 'g', 'clé')).toBe(false)
    expect(groups[0].image_url).toBeNull()
  })

  it('Lee Know en solo reprend sa photo et son vrai nom de Stray Kids', async () => {
    const groups = [group({ name: 'Lee Know', is_solo: true })]
    const solo = { id: 's', group_id: 'g', position: 'Soloist', photo_url: null, real_name: null }
    const member = {
      id: 'm',
      group_id: 'skz',
      canonical_id: 's',
      photo_url: 'https://x/leeknow.webp',
      real_name: 'Lee Minho',
      birthday: '1998-10-25',
    }
    const members: Row[] = [solo, member]
    expect(await findFirstImage(fakeDb({ groups, members }), 'g')).toBe(true)
    expect(groups[0].image_url).toBe('https://x/leeknow.webp')
    expect(solo).toMatchObject({ photo_url: 'https://x/leeknow.webp', real_name: 'Lee Minho' })
  })
})
