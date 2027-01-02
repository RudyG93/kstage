import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeDb, type Row } from '../../../tests/helpers/fake-db'
import { isFollowed, pickThumbnail, refreshGroupImages } from './group-image'

const thumb = (video: string) => `https://i.ytimg.com/vi/${video}/hq720.jpg`
/** Le nombre de visages que Cloudinary compte sur chaque vignette. */
const faces = (seen: Record<string, number>) => async (url: string) =>
  seen[/vi\/([^/]+)/.exec(url)![1]] ?? null

describe('pickThumbnail', () => {
  it('le dernier clip où l’on voit du monde, pas un membre seul ni un décor', async () => {
    const seen = { giselle: 1, deer: 0, lemonade: 3, rich: 3 }
    expect(await pickThumbnail(['giselle', 'deer', 'lemonade', 'rich'], 2, faces(seen))).toBe(
      thumb('lemonade'),
    )
  })

  it('trop vieux, le groupe entier : mieux vaut un visage d’aujourd’hui', async () => {
    const videos = ['a', 'b', 'c', 'd', 'e', 'vieux']
    const seen = { a: 0, b: 1, c: 0, d: 1, e: 0, vieux: 3 }
    expect(await pickThumbnail(videos, 2, faces(seen))).toBe(thumb('b'))
  })

  it('personne nulle part : la dernière ; vignette illisible : la suivante', async () => {
    expect(await pickThumbnail(['a', 'b'], 2, faces({ a: 0, b: 0 }))).toBe(thumb('a'))
    expect(await pickThumbnail(['morte', 'b'], 2, faces({ b: 0 }))).toBe(thumb('b'))
    expect(await pickThumbnail(['a'], 2, faces({}))).toBeNull()
  })

  it('les peluches de DAY6 ne sont pas DAY6', async () => {
    const seen = { R856GYdEcPg: 2, scene: 2 }
    expect(await pickThumbnail(['R856GYdEcPg', 'scene'], 2, faces(seen))).toBe(thumb('scene'))
  })
})

it('isFollowed : une image choisie ou importée reste', () => {
  const store = 'https://x.supabase.co/storage/v1/object/public'
  expect(isFollowed(null)).toBe(true)
  expect(isFollowed(thumb('a'))).toBe(true)
  expect(isFollowed(`${store}/member-photos/m.webp`)).toBe(true)
  expect(isFollowed(`${store}/group-photos/admin-g.webp`)).toBe(false)
  expect(isFollowed(`${store}/group-photos/rescene.webp`)).toBe(false)
})

describe('refreshGroupImages', () => {
  const group = (over: Row = {}): Row => ({
    id: 'g',
    name: 'A2O SOUL',
    name_aliases: [],
    image_url: null,
    is_solo: false,
    ...over,
  })
  const clip = (title: string, video: string, over: Row = {}): Row => ({
    title,
    group_id: 'g',
    type: 'mv',
    mv_kind: 'main',
    hidden: false,
    start_at: '2026-01-01T00:00:00Z',
    source_url: `https://www.youtube.com/watch?v=${video}`,
    ...over,
  })
  /** Cloudinary compte deux visages partout ; YouTube donne l'avatar de cette chaîne. */
  const world = (channel?: string) =>
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('googleapis'))
        return Response.json({
          items: [{ snippet: { title: channel, thumbnails: { high: { url: AVATAR } } } }],
        })
      const png = Buffer.alloc(24)
      png.writeUInt32BE(3, 16)
      return new Response(png)
    })
  const AVATAR = 'https://yt3.ggpht.com/a'
  const YOUTUBE = [{ group_id: 'g', type: 'youtube_api', channel_id: 'UC1' }]
  const refresh = (tables: Record<string, Row[]>) =>
    refreshGroupImages(fakeDb(tables), { youtubeKey: 'clé' })
  vi.hoisted(() => (process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME = 'nuage'))
  afterEach(() => vi.unstubAllGlobals())

  it('un nouveau clip change l’image tout seul', async () => {
    world()
    const groups = [group({ image_url: thumb('ancienclip0') })]
    const events = [clip('Nouveau', 'nouveauclip'), clip('Ancien', 'ancienclip0')]
    expect((await refresh({ groups, events })).updated).toEqual(['A2O SOUL'])
    expect(groups[0].image_url).toBe(thumb('nouveauclip'))
  })

  it('jamais le clip d’un membre seul, ni un clip masqué', async () => {
    world()
    const groups = [group({ image_url: thumb('ancienclip0') })]
    const events = [
      clip('Giselle', 'soloclip000', { member_id: 'm' }),
      clip('Reprise', 'cacheclip00', { hidden: true }),
    ]
    expect((await refresh({ groups, events })).updated).toEqual([])
    expect(groups[0].image_url).toBe(thumb('ancienclip0'))
  })

  it('sans clip, l’avatar de sa chaîne ; jamais celui d’un label', async () => {
    world('A2O SOUL')
    const groups = [group()]
    expect((await refresh({ groups, sources: YOUTUBE })).without).toEqual([])
    expect(groups[0].image_url).toBe(AVATAR)

    world('1theK (원더케이)')
    const bestie = [group({ name: 'BESTie' })]
    expect((await refresh({ groups: bestie, sources: YOUTUBE })).without).toEqual(['BESTie'])
    expect(bestie[0].image_url).toBeNull()
  })

  it('Lee Know en solo reprend sa photo et son vrai nom de Stray Kids', async () => {
    world()
    const groups = [group({ name: 'Lee Know', is_solo: true })]
    const solo = {
      id: 's',
      stage_name: 'Lee Know',
      group_id: 'g',
      position: 'Soloist',
      photo_url: null,
      real_name: null,
      groups: { is_solo: true },
    }
    const member = {
      id: 'm',
      stage_name: 'Lee Know',
      group_id: 'skz',
      canonical_id: 's',
      groups: { is_solo: false },
      photo_url: 'https://x/leeknow.webp',
      real_name: 'Lee Minho',
      birthday: '1998-10-25',
    }
    await refresh({ groups, members: [solo, member], events: [clip('Phone Me', 'phonemeclip')] })
    expect(groups[0].image_url).toBe('https://x/leeknow.webp')
    expect(solo).toMatchObject({ photo_url: 'https://x/leeknow.webp', real_name: 'Lee Minho' })
  })

  // Fandom refuse ses images aux robots : sans clip, Aura serait restée invisible.
  it('Aura prend la vignette de son clip, sorti sur la page de tripleS', async () => {
    world()
    const groups = [group({ id: 'aura', name: 'Aura' })]
    const members = [
      {
        id: 'a1',
        stage_name: 'Seoyeon',
        group_id: 'aura',
        canonical_id: 't1',
        groups: { is_solo: false },
      },
      {
        id: 't1',
        stage_name: 'Seoyeon',
        group_id: 'triples',
        canonical_id: null,
        groups: { is_solo: false },
      },
    ]
    const events = [
      clip("tripleS 'Baby Flower' MV", 'autreclip00', { group_id: 'triples' }),
      clip('tripleS(트리플에스) Aura ‘Dream Drip’ Official MV', 'eznv4iznl_w', {
        group_id: 'triples',
      }),
    ]
    await refresh({ groups, members, events })
    expect(groups[0].image_url).toBe(thumb('eznv4iznl_w'))
  })

  it('une sous-unité rangée chez son groupe : la vignette du clip qu’elle signe', async () => {
    world()
    // « MAMAMOO+ » et MAMAMOO, c'est le même nom à un signe près.
    const groups = [group({ id: 'plus', name: 'MAMAMOO+', part_of: 'mmm' })]
    const events = [
      clip('[MV] 마마무 (MAMAMOO) - HIP', 'hipdugroupe', { group_id: 'mmm' }),
      clip("[MV] 마마무+ (MAMAMOO+) 'GGBB'", 'ggbbduo0000', {
        group_id: 'mmm',
        singers: 'MAMAMOO+',
      }),
    ]
    await refresh({ groups, members: [], events })
    expect(groups[0].image_url).toBe(thumb('ggbbduo0000'))

    // Sans clip à elle, l'image de son groupe ; et elle la quitte le jour où le clip arrive.
    const family = [
      group({ id: 'mmm', name: 'MAMAMOO', image_url: 'https://x/group-photos/choisie.webp' }),
      group({ id: 'plus', name: 'MAMAMOO+', part_of: 'mmm' }),
    ]
    await refresh({ groups: family, members: [], events: [] })
    expect(family[1].image_url).toBe('https://x/group-photos/choisie.webp')
    await refresh({ groups: family, members: [], events })
    expect(family.map(({ image_url }) => image_url)).toEqual([
      'https://x/group-photos/choisie.webp',
      thumb('ggbbduo0000'),
    ])
  })

  // Le 2026-12-28, la vignette du clip solo de Mimi est devenue l'image d'OH MY GIRL.
  it('un groupe ne prend rien sur la page d’une membre en solo', async () => {
    world()
    const groups = [group({ id: 'omg', name: 'Oh My Girl', image_url: thumb('ancienclip0') })]
    const members = [
      {
        id: 'm1',
        stage_name: 'Mimi',
        group_id: 'omg',
        canonical_id: 's1',
        groups: { is_solo: false },
      },
      {
        id: 's1',
        stage_name: 'Mimi',
        group_id: 'mimi',
        canonical_id: null,
        groups: { is_solo: true },
      },
    ]
    const events = [
      clip("MIMI(미미) (OH MY GIRL) 'Bish Bash Bosh' MV", 'soloclip000', { group_id: 'mimi' }),
      clip("오마이걸(OH MY GIRL) 'Oh My' MV", 'iKSo8shldrI', { group_id: 'omg' }),
    ]
    await refresh({ groups, members, events })
    expect(groups[0].image_url).toBe(thumb('iKSo8shldrI'))
  })

  it('un clip solo sorti sur la page du groupe ne l’illustre pas, sauf s’il n’a que ça', async () => {
    world()
    const members = [
      {
        id: 'm1',
        stage_name: 'Margo',
        group_id: 'g',
        canonical_id: null,
        groups: { is_solo: false },
      },
    ]
    const solo = clip('MARGO [N-ID] ‘MY BLOOD’ Official Music Video', 'soloclip000')
    const groups = [group({ name: 'N-ID', image_url: thumb('ancienclip0') })]
    await refresh({ groups, members, events: [solo, clip('N-ID ‘Together’ MV', 'ensemble000')] })
    expect(groups[0].image_url).toBe(thumb('ensemble000'))
    await refresh({ groups, members, events: [solo] })
    expect(groups[0].image_url).toBe(thumb('soloclip000'))
  })
})
