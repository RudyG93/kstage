import { describe, expect, it } from 'vitest'
import { pickImages, picksFor, whatAnswers } from './portrait-picks'

const member = (id: string, stage_name: string, real_name: string | null = null) => ({
  id,
  stage_name,
  real_name,
})
const video = (videoId: string, title: string) => ({ videoId, title })
const ids = (picks: { videoId: string }[]) => [...new Set(picks.map((pick) => pick.videoId))]

describe('picksFor', () => {
  // Titres réels, relevés le 2026-12-24 sur les chaînes de TRI.BE et de N-ID.
  const val = member('val', 'Val')
  const margo = member('margo', 'Margo')
  const videos = [
    video('duo', 'Margo X Val — Bring Me To Life (Evanescence Cover) | N-ID'),
    video('live', 'N-ID (엔아이디) Live Stream'),
    video('seul', '[N-ID] VAL Profile Film'),
    video('faux', 'Carnival — dance practice'),
  ]

  it('propose d’abord la vidéo où l’artiste est seul', () => {
    const picks = picksFor([val, margo], videos)
    expect(ids(picks.val)).toEqual(['seul', 'duo'])
    expect(ids(picks.margo)).toEqual(['duo'])
  })

  it('ne confond pas « Val » et « Carnival »', () => {
    expect(ids(picksFor([val], videos).val)).not.toContain('faux')
  })

  it('reconnaît un nom coupé ou un vrai nom', () => {
    const songsun = member('s', 'Songsun', 'Kim Songseon')
    const picks = picksFor([songsun], [video('a', '[TRI.BE View-log] Song Sun Daily VLOG')])
    expect(ids(picks.s)).toEqual(['a'])
  })

  it('donne quatre images par vidéo, celles sans texte en premier', () => {
    expect(picksFor([val], [videos[2]]).val.map((pick) => pick.frame)).toEqual([1, 2, 3, 0])
  })

  it('ne propose rien plutôt qu’une vidéo du groupe', () => {
    expect(picksFor([member('x', 'Tayang')], videos).x).toEqual([])
  })
})

it('whatAnswers : une chaîne morte ne prive pas de l’autre (PINKVERSE en a une)', async () => {
  const dead = () => Promise.reject(new Error('404'))
  await expect(whatAnswers([Promise.resolve(['a', 'b']), dead()])).resolves.toEqual(['a', 'b'])
  await expect(whatAnswers([dead(), dead()])).rejects.toThrow('404')
  await expect(whatAnswers([])).resolves.toEqual([])
})

it('pickImages : la grande image a un repli', () => {
  const pick = { videoId: 'abcdefghijk', title: '', frame: 2 as const }
  expect(pickImages(pick)).toEqual({
    small: 'https://i.ytimg.com/vi/abcdefghijk/mq2.jpg',
    large: [
      'https://i.ytimg.com/vi/abcdefghijk/maxres2.jpg',
      'https://i.ytimg.com/vi/abcdefghijk/hq2.jpg',
    ],
  })
  expect(pickImages({ ...pick, frame: 0 }).small).toContain('/mqdefault.jpg')
})
