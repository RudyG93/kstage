import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeDb, type Row } from '../../../tests/helpers/fake-db'
import { findFirstImage } from './first-image'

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

  // Fandom refuse ses images aux robots : sans clip, Aura serait restée invisible.
  it('Aura prend la vignette de son clip, sorti sur la page de tripleS', async () => {
    vi.stubGlobal('fetch', async () => new Response())
    const groups = [group({ id: 'aura', name: 'Aura' })]
    const members = [
      { id: 'a1', group_id: 'aura', canonical_id: 't1' },
      { id: 't1', group_id: 'triples', canonical_id: null },
    ]
    const clip = (title: string, video: string) => ({
      title,
      group_id: 'triples',
      type: 'mv',
      mv_kind: 'main',
      hidden: false,
      source_url: `https://www.youtube.com/watch?v=${video}`,
    })
    const events = [
      clip("tripleS 'Baby Flower' MV", 'autreclip00'),
      clip('tripleS(트리플에스) Aura ‘Dream Drip’ Official MV', 'eznv4iznl_w'),
    ]
    expect(await findFirstImage(fakeDb({ groups, members, events }), 'aura')).toBe(true)
    expect(groups[0].image_url).toBe('https://i.ytimg.com/vi/eznv4iznl_w/maxresdefault.jpg')
  })
})
