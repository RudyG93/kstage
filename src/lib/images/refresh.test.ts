import { describe, expect, it } from 'vitest'
import { avatarForGroup, photosBroken, type MemberPhotosSummary } from './refresh'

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
