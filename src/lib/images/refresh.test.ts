import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import type { Person } from '@/lib/sources/owners'
import type { MemberPhotosSummary } from './refresh'

vi.hoisted(() => (process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME = 'nuage'))
const { avatarForGroup, photosBroken, refreshYtBanners } = await import('./refresh')

const run = (over: Partial<MemberPhotosSummary>): MemberPhotosSummary => ({
  checked: 100,
  updated: 0,
  misses: 40,
  failures: 0,
  refused: 0,
  firstError: null,
  batchFailures: 0,
  apiErrors: 0,
  sharedRejected: 0,
  apiBlocked: false,
  ...over,
})

describe('photosBroken', () => {
  it('voit la panne du 2026-09-12 : tout échoue, mais sous la moitié du lot', () => {
    expect(photosBroken(run({ failures: 12 }))).toBe(true)
    expect(photosBroken(run({ failures: 44 }))).toBe(true)
  })
  it('laisse passer un run sans rien à télécharger, ou avec quelques ratés', () => {
    expect(photosBroken(run({}))).toBe(false)
    expect(photosBroken(run({ failures: 1 }))).toBe(false)
    expect(photosBroken(run({ failures: 6, updated: 9 }))).toBe(false)
  })
  it('un refus de Fandom n’est pas une panne : sinon l’alerte sonnerait chaque jour', () => {
    expect(photosBroken(run({ refused: 5 }))).toBe(false)
  })
  it('garde les autres signaux', () => {
    expect(photosBroken(run({ apiBlocked: true }))).toBe(true)
    expect(photosBroken(run({ failures: 60, updated: 5 }))).toBe(true)
  })
})

describe('avatarForGroup', () => {
  const channel = (title: string, url = 'https://yt3.googleusercontent.com/new=s800') => ({
    title,
    thumbnails: { high: { url } },
  })
  const group = (name: string, image_url: string | null) => ({
    name,
    name_aliases: null,
    image_url,
  })

  it('dépanne un groupe sans image', () => {
    expect(avatarForGroup(group('BEGRITZ', null), channel('BEGRITZ'))).toContain('/new=')
  })

  it('suit l’avatar quand il change, sans réécrire le même', () => {
    const old = group('NewKin', 'https://yt3.googleusercontent.com/old=s800')
    expect(avatarForGroup(old, channel('NewKin'))).toContain('/new=')
    const same = group('NewKin', 'https://yt3.googleusercontent.com/new=s800')
    expect(avatarForGroup(same, channel('NewKin'))).toBeNull()
  })

  it('ne remplace jamais une vraie photo', () => {
    const spotify = group('aespa', 'https://i.scdn.co/image/abc')
    expect(avatarForGroup(spotify, channel('aespa'))).toBeNull()
  })

  it('refuse le logo d’un label', () => {
    expect(avatarForGroup(group('Cluez', null), channel('카론 유니버스 W'))).toBeNull()
  })
})

describe('refreshYtBanners', () => {
  afterEach(() => vi.unstubAllGlobals())

  const artist = (id: string, banner_yt_url: string | null = null) => ({
    id,
    name: id,
    name_aliases: [],
    image_url: 'https://i.ytimg.com/vi/x/hq720.jpg',
    banner_yt_url,
  })
  const source = (group_id: string, channel_id: string, subscriber_count = 1) => ({
    id: `${group_id}-${channel_id}`,
    type: 'youtube_api',
    group_id,
    channel_id,
    subscriber_count,
  })
  const bannerOf = (channel: string) => `https://yt3.googleusercontent.com/${channel}`

  /** `sizes` : ce qui reste d'un bandeau de 2560 × 1440 sans ses bords unis. */
  const bannersAfter = async (
    groups: ReturnType<typeof artist>[],
    sources: ReturnType<typeof source>[],
    {
      closed = [],
      sizes = {},
      members = [],
    }: { closed?: string[]; sizes?: Record<string, number[]>; members?: Person[] } = {},
  ) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (address: string) => {
        const url = new URL(address)
        if (url.hostname === 'res.cloudinary.com') {
          const channel = Object.keys(sizes).find((id) => address.includes(id))
          const [width, height] = channel ? sizes[channel] : [2560, 1440]
          const headers = new Headers(
            width === 0 ? { 'x-cld-error': 'Entire image was trimmed.' } : {},
          )
          const body = { input: { width: 2560, height: 1440 }, output: { width, height } }
          return { ok: width > 0, headers, json: async () => body }
        }
        const items = url.searchParams
          .get('id')!
          .split(',')
          .filter((id) => !closed.includes(id))
          .map((id) => ({
            id,
            brandingSettings: { image: { bannerExternalUrl: bannerOf(id) } },
          }))
        return { ok: true, json: async () => ({ items }) }
      }),
    )
    const { sharedOnly } = await refreshYtBanners(
      fakeDb({ groups, sources, members: members.map((one) => ({ ...one })) }),
      'clé',
    )
    return {
      sharedOnly,
      banners: Object.fromEntries(groups.map(({ id, banner_yt_url }) => [id, banner_yt_url])),
    }
  }

  it('le bandeau d’un groupe suit sa chaîne, même si ses membres la lisent aussi', async () => {
    const { banners, sharedOnly } = await bannersAfter(
      [artist('BLACKPINK'), artist('Jisoo'), artist('Rosé'), artist('AKMU'), artist('Lone')],
      [
        source('BLACKPINK', 'UC-blackpink', 102),
        source('Jisoo', 'UC-blackpink', 102),
        source('Rosé', 'UC-blackpink', 102),
        source('Rosé', 'UC-rose', 20),
        // La chaîne de YG, que lisent deux groupes.
        source('BLACKPINK', 'UC-yg', 8),
        source('AKMU', 'UC-yg', 8),
        source('Lone', 'UC-lone'),
      ],
      {
        members: [
          { id: 'bp-jisoo', group_id: 'BLACKPINK', canonical_id: 'jisoo' },
          { id: 'bp-rose', group_id: 'BLACKPINK', canonical_id: 'rose' },
          { id: 'jisoo', group_id: 'Jisoo', canonical_id: null },
          { id: 'rose', group_id: 'Rosé', canonical_id: null },
          { id: 'suhyun', group_id: 'AKMU', canonical_id: null },
          { id: 'lone', group_id: 'Lone', canonical_id: null },
        ],
      },
    )
    expect(banners).toEqual({
      BLACKPINK: `${bannerOf('UC-blackpink')}=w2560`,
      Jisoo: null,
      Rosé: `${bannerOf('UC-rose')}=w2560`,
      AKMU: null,
      Lone: `${bannerOf('UC-lone')}=w2560`,
    })
    expect(sharedOnly).toBe(2)
  })

  it('sans ses bandes noires, et jamais vide', async () => {
    const kept = `${bannerOf('UC-verivery')}=w2560-fcrop64=1,00005a57ffffa5a8`
    const { banners } = await bannersAfter(
      [artist('BIGBANG'), artist('ASTRO'), artist('Kim Ji Woong'), artist('VERIVERY', kept)],
      [
        source('BIGBANG', 'UC-bigbang'),
        source('ASTRO', 'UC-astro'),
        source('Kim Ji Woong', 'UC-jiwoong'),
        source('VERIVERY', 'UC-verivery'),
      ],
      // ASTRO : un logo sur un fond uni. Kim Ji Woong : une image toute blanche.
      { sizes: { 'UC-bigbang': [2560, 504], 'UC-astro': [684, 130], 'UC-jiwoong': [0, 0] } },
    )
    expect(banners).toEqual({
      BIGBANG: `${bannerOf('UC-bigbang')}=w2560-fcrop64=1,00005a57ffffa5a8`,
      ASTRO: `${bannerOf('UC-astro')}=w2560`,
      'Kim Ji Woong': null,
      VERIVERY: kept,
    })
  })

  it('s’en va avec sa chaîne : fermée, ou retirée parce que c’était celle d’un homonyme', async () => {
    const old = `${bannerOf('old')}=w2560`
    const artists = () => [artist('VVS', old), artist('Kevin', old), artist('IVE')]
    const sources = [source('VVS', 'UC-vvs'), source('IVE', 'UC-ive')]
    const { banners } = await bannersAfter(artists(), sources, { closed: ['UC-vvs'] })
    expect(banners).toEqual({ VVS: null, Kevin: null, IVE: `${bannerOf('UC-ive')}=w2560` })
    // YouTube ne répond rien : on ne touche à rien.
    const silent = await bannersAfter(artists(), sources, { closed: ['UC-vvs', 'UC-ive'] })
    expect(silent.banners).toMatchObject({ VVS: old, IVE: null })
  })
})
