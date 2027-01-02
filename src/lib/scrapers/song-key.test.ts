import { describe, expect, it } from 'vitest'
import { translatorFor } from '@/lib/i18n/dictionaries'
import { songTitleKey, versionLabel, videoLabel } from './song-key'

// Titres RÉELS (chaînes officielles, vérifiés le 2026-08-21).
describe('songTitleKey', () => {
  it('extrait la chanson entre guillemets simples', () => {
    expect(songTitleKey("KISS OF LIFE (키스오브라이프) 'Bad News' Official Music Video")).toBe(
      'badnews',
    )
  })
  it('rapproche le MV et son Performance Video', () => {
    const mv = songTitleKey("KISS OF LIFE (키스오브라이프) 'Bad News' Official Music Video")
    const pv = songTitleKey("KISS OF LIFE (키스오브라이프) 'Bad News' Performance Video")
    expect(pv).toBe(mv)
  })
  it('ignore les suffixes de déclinaison (Side A/B)', () => {
    const a = songTitleKey('OURBIRTHDAY “HUNGRY (Side A)” Performance Video')
    const b = songTitleKey('OURBIRTHDAY “HUNGRY (Side B)” Performance Video')
    expect(a).toBe('hungry')
    expect(b).toBe('hungry')
  })
  it('distingue deux chansons différentes', () => {
    expect(songTitleKey("KISS OF LIFE 'Painting' Special Video")).not.toBe(
      songTitleKey("KISS OF LIFE 'Bad News' Official Music Video"),
    )
  })
})

describe('versionLabel', () => {
  it.each([
    ["aespa 에스파 'LEMONADE (Zedd Remix)' MV", 'Zedd Remix'],
    ["NCT WISH 엔시티 위시 'WISH (Japanese Ver.)' MV", 'Japanese Ver.'],
    ["aespa 에스파 'Dirty Work' Performance Video", 'Performance video'],
    ["ENHYPEN (엔하이픈) 'I Want You' MV (for ENGENE)", 'Alternate version'],
    ["LE SSERAFIM (르세라핌) 'CRAZY -Japanese ver.-' Official MV", 'Japanese ver.'],
    [
      'iKON - DUMB & DUMBER M/V Japanese Short Ver. (from Single 「DUMB & DUMBER」)',
      'Japanese Short Ver.',
    ],
  ])('%s → %s', (title, label) => {
    expect(versionLabel(title, translatorFor('en'))).toBe(label)
  })
})

// Une performance se disait « Clip », et son titre était celui du clip (2027-01-02).
describe('videoLabel', () => {
  it.each([
    ['main', "aespa 에스파 'LEMONADE' MV", 'MV'],
    ['performance', "aespa 에스파 'Dirty Work' Performance Video", 'Performance video'],
    ['other_version', "RESCENE (리센느) 'UhUh' (FLOWER_Vertical ver.)", 'FLOWER_Vertical ver.'],
    // Le titre affiché le dit déjà : « LEMONADE (Zedd Remix) ».
    ['other_version', "aespa 에스파 'LEMONADE (Zedd Remix)' MV", 'MV'],
  ])('%s : %s → %s', (mv_kind, title, label) => {
    expect(videoLabel({ title, mv_kind }, translatorFor('en'))).toBe(label)
  })
})
