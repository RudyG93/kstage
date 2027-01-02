import { describe, expect, it } from 'vitest'
import type { UploadItem } from '../youtube'
import { creditOf, groupsInTitle, isFullyRead, nextLineupState, stageVideos } from './aired-lineups'

describe('nextLineupState', () => {
  it('une vidéo prouve le passage, même dans un épisode mal couvert', () => {
    expect(nextLineupState({ hasVideo: true, current: 'unconfirmed', conclusive: false })).toBe(
      'aired',
    )
  })

  it('ne retire jamais un passage déjà constaté', () => {
    // TWICE, Music Core du 2026-11-28 : l'épisode sortait de la fenêtre lue.
    expect(nextLineupState({ hasVideo: false, current: 'aired', conclusive: true })).toBeNull()
  })

  it('sans vidéo, ne tranche que si l’épisode a été lu en entier', () => {
    expect(nextLineupState({ hasVideo: false, current: 'announced', conclusive: false })).toBeNull()
    expect(nextLineupState({ hasVideo: false, current: 'announced', conclusive: true })).toBe(
      'unconfirmed',
    )
  })
})

describe('isFullyRead', () => {
  it('exige d’avoir lu jusqu’avant le jour de diffusion', () => {
    expect(isFullyRead('2026-11-28', Date.parse('2026-11-27T10:00:00+09:00'))).toBe(true)
    expect(isFullyRead('2026-11-28', Date.parse('2026-11-28T16:30:00+09:00'))).toBe(false)
    expect(isFullyRead('2026-11-28', Infinity)).toBe(false)
  })
})

describe('groupsInTitle : à qui est ce passage', () => {
  const NAMES: Record<string, string[]> = {
    TWICE: ['트와이스'],
    Nayeon: ['나연'],
    'Stray Kids': ['스트레이 키즈'],
    HyunJin: ['현진'],
    Jin: ['진'],
    IU: [],
    Secret: ['시크릿'],
    'SECRET NUMBER': ['시크릿넘버'],
  }
  const roster = {
    byNeedle: new Map(
      Object.entries(NAMES).flatMap(([name, aliases]) =>
        [name, ...aliases].map((n) => [n.toLowerCase().replaceAll(' ', ''), name] as const),
      ),
    ),
    nameById: new Map(Object.keys(NAMES).map((name) => [name, name])),
    aliasesById: new Map(Object.entries(NAMES)),
    homes: new Map([
      ['Nayeon', ['TWICE']],
      ['HyunJin', ['Loossemble']],
      ['Jin', ['BTS']],
      ['IU', []],
    ]),
  }
  it.each([
    ['NAYEON (나연(TWICE)) - BABY ANGEL | Show! MusicCore', ['Nayeon']],
    ['BABY ANGEL - 나연 (TWICE) | SBS 261129 방송', ['Nayeon']],
    ['TWICE (트와이스) - LUCKY | Show! MusicCore', ['TWICE']],
    ['HYUNJIN (현진(Stray Kids)) - DANG | Show! MusicCore', ['Stray Kids']],
    ['PARK WOO JIN (박우진) - STAMINA | Show! MusicCore', []],
    ['SECRET NUMBER (시크릿넘버) - TAP', ['SECRET NUMBER']],
    ['SECRET (시크릿) - Madonna', ['Secret']],
  ])('%s', (title, artists) => {
    expect(groupsInTitle(title, roster)).toEqual(artists)
  })
})

describe('creditOf : la chanson porte parfois le nom d’un autre artiste', () => {
  it.each([
    ['show-champion', '[최초 공개] 현식(XODIAC) - After School l Show Champion l EP.608', /XODIAC/],
    [
      'show-champion',
      '[SPECIAL STAGE] ONEWE(원위) - 청천을 (靑天乙 : Dreamcatcher) l EP.600',
      /ONEWE/,
    ],
    ['music-core', 'TREASURE (트레저) - Highlight | Show! MusicCore | MBC261107방송', /TREASURE/],
    [
      'm-countdown',
      "'최초 공개' A2O MAY - WINNER #엠카운트다운 EP.940 | Mnet 260806 방송",
      /A2O MAY/,
    ],
    ['music-bank', 'WINNER - 온유 (ONEW) [뮤직뱅크/Music Bank] | KBS 260724 방송', /ONEW/],
    ['inkigayo', 'Secret - ILLIT | SBS 261004 방송', /ILLIT/],
    [
      'the-show',
      "[FAN PICK CAM 4K] EVNNE - LEE JEONGHYEON 'Secret' [THE SHOW] 261103 방송",
      /EVNNE/,
    ],
    ['inkigayo', "[안방1열 풀캠4K] 파우 'Highlight' (POW FullCam) @SBS Inkigayo 260816", /POW/],
    [
      'show-champion',
      '[SOLO HOT DEBUT] 마시로 (MASHIRO)- HOTLINE l Show Champion l EP.610',
      /MASHIRO/,
    ],
  ] as const)('%s : %s', (show, title, artist) => {
    const credit = creditOf(title, show)
    expect(credit).toMatch(artist)
    expect(credit).not.toMatch(/After School|Dreamcatcher|Highlight|WINNER|Secret|HOT DEBUT/)
  })

  it('garde le nom écrit en deux parties', () => {
    expect(creditOf('Red Velvet - IRENE & SEULGI - Monster | Show! MusicCore', 'music-core')).toBe(
      'Red Velvet - IRENE & SEULGI',
    )
  })
})

describe('stageVideos : la scène, et une autre là où elle est bloquée', () => {
  const video = (videoId: string) =>
    ({ videoId, title: '', description: '', publishedAt: '', thumbnailUrl: null }) as UploadItem
  const [scene, short, wide] = ['scene', 'short', 'wide'].map(video)
  const details = new Map([
    ['scene', { durationSec: 200, blockedIn: ['JP'] }],
    ['short', { durationSec: 30, blockedIn: [] }],
    ['wide', { durationSec: 205, blockedIn: [] }],
  ])
  const nothing = { stage_url: null, video_blocked_in: null }
  const watch = (id: string) => `https://www.youtube.com/watch?v=${id}`

  it('MBC laisse son plan large ouvert au Japon', () => {
    expect(stageVideos(nothing, [scene, short, wide], details)).toEqual({
      stage_url: watch('scene'),
      image_url: null,
      video_blocked_in: ['JP'],
      stage_alt_url: watch('wide'),
    })
    // La scène est déjà là : il ne manque que l'autre.
    expect(
      stageVideos(
        { stage_url: watch('scene'), video_blocked_in: ['JP'] },
        [scene, short, wide],
        details,
      ),
    ).toEqual({ stage_alt_url: watch('wide') })
  })

  it('ouverte partout, elle suffit ; rien de neuf, on ne touche à rien', () => {
    expect(stageVideos(nothing, [wide, scene], details)).toEqual({
      stage_url: watch('wide'),
      image_url: null,
      video_blocked_in: [],
    })
    expect(
      stageVideos({ stage_url: watch('scene'), video_blocked_in: ['JP'] }, [scene, short], details),
    ).toBeNull()
    expect(stageVideos(nothing, [short], details)).toBeNull()
  })
})
