import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { avatarForGroup, photosBroken, refreshYtBanners, type MemberPhotosSummary } from './refresh'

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

  const artist = (id: string, is_solo = false) => ({
    id,
    name: id,
    name_aliases: [],
    image_url: 'https://i.ytimg.com/vi/x/hq720.jpg',
    banner_yt_url: null,
    is_solo,
  })
  const source = (group_id: string, channel_id: string, subscriber_count: number) => ({
    id: `${group_id}-${channel_id}`,
    type: 'youtube_api',
    group_id,
    channel_id,
    subscriber_count,
  })

  it('le bandeau d’un groupe suit sa chaîne, même si ses membres la lisent aussi', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({
        ok: true,
        json: async () => ({
          items: new URL(url).searchParams
            .get('id')!
            .split(',')
            .map((id) => ({
              id,
              brandingSettings: { image: { bannerExternalUrl: `https://yt3/${id}` } },
            })),
        }),
      })),
    )
    const tables = {
      groups: [
        artist('BLACKPINK'),
        artist('Jisoo', true),
        artist('Rosé', true),
        artist('AKMU'),
        artist('Lone', true),
      ],
      sources: [
        source('BLACKPINK', 'UC-blackpink', 102),
        source('Jisoo', 'UC-blackpink', 102),
        source('Rosé', 'UC-blackpink', 102),
        source('Rosé', 'UC-rose', 20),
        // La chaîne de YG, que lisent deux groupes.
        source('BLACKPINK', 'UC-yg', 8),
        source('AKMU', 'UC-yg', 8),
        source('Lone', 'UC-lone', 1),
      ],
    }
    const { sharedOnly } = await refreshYtBanners(fakeDb(tables), 'clé')
    expect(
      Object.fromEntries(tables.groups.map(({ id, banner_yt_url }) => [id, banner_yt_url])),
    ).toEqual({
      BLACKPINK: 'https://yt3/UC-blackpink=w2560',
      Jisoo: null,
      Rosé: 'https://yt3/UC-rose=w2560',
      AKMU: null,
      Lone: 'https://yt3/UC-lone=w2560',
    })
    expect(sharedOnly).toBe(2)
  })
})
