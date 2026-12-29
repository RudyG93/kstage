import { describe, expect, it } from 'vitest'
import { buildStory, isClipOf, type ReleaseNotes } from './story'

// « Perfect Storm » de TXT, tel que la base et Kpop Wiki le racontent (2026-12-29).
const release = {
  title: 'TXT 9th Mini Album – PERFECT STORM (2026)',
  start_at: '2026-11-15T15:00:00Z',
  status: 'tentative',
  teaser_url: null as string | null,
}
const txt = { name: 'TXT', artist_slug: null }
const track = (title: string) => ({ title, original: null, credit: null, seconds: 150 })
const notes: ReleaseNotes = {
  wiki_page: 'Perfect Storm',
  kind: 'ep',
  title_tracks: ['Angel Bite'],
  tracks: [
    track('Storm Is...'),
    track('Angel Bite'),
    track('Higher Love'),
    track('Angel Bite (Inst.)'),
  ],
  videos: [
    { id: 'mv000000001', label: '"Angel Bite" music video', published_at: '2026-11-16T09:00:00Z' },
    { id: 'behind00001', label: 'MV behind the scenes', published_at: '2026-11-18T09:00:00Z' },
    { id: 'teaser00002', label: 'MV teaser #1', published_at: '2026-11-13T15:00:00Z' },
    { id: 'teaser00001', label: 'Concept films: Day', published_at: '2026-10-30T15:00:00Z' },
    { id: 'preview0001', label: 'Preview videos: Full', published_at: '2026-11-15T16:00:00Z' },
    { id: 'fancam00001', label: 'Fancam', published_at: '2026-11-20T09:00:00Z' },
  ],
}
const clip = (
  id: string,
  title: string,
  start_at: string,
  mv_kind: 'main' | 'member' = 'main',
) => ({
  id,
  slug: `txt-${id}`,
  title,
  start_at,
  source_url: `https://www.youtube.com/watch?v=${id}`,
  mv_kind,
})
const stage = (id: string, day: string, stage_title: string | null = null) => ({
  id,
  start_at: `${day}T06:15:00Z`,
  stage_title,
})
const win = (show_title: string, kst_day: string, winner_song: string) => ({
  show_title,
  kst_day,
  winner_song,
})
const story = (over: Partial<Parameters<typeof buildStory>[0]> = {}) =>
  buildStory({
    release,
    group: txt,
    notes,
    clips: [
      clip('other000001', "TXT 'Beautiful Strangers' Official MV", '2026-09-01T09:00:00Z'),
      clip('higher00001', "TXT 'Higher Love' Official MV", '2026-12-10T09:00:00Z'),
      clip(
        'mv000000001',
        "TXT (투모로우바이투게더) 'Angel Bite' Official MV",
        '2026-11-16T09:00:00Z',
      ),
    ],
    stages: [stage('avant', '2026-11-10'), stage('un', '2026-11-20'), stage('noel', '2026-12-26')],
    wins: [
      win('Music Bank', '2026-11-27', 'Angel Bite'),
      win('Music Core', '2026-11-28', 'Another Song'),
    ],
    nextReleaseAt: null,
    ...over,
  })

describe('un comeback', () => {
  it('garde ses clips, le principal d’abord, et relie chaque titre au sien', () => {
    const { clips, tracks } = story()
    expect(clips.map(({ slug }) => slug)).toEqual(['txt-mv000000001', 'txt-higher00001'])
    expect(tracks.map((t) => [t.title, t.isTitleTrack, t.mvSlug])).toEqual([
      ['Storm Is...', false, null],
      ['Angel Bite', true, 'txt-mv000000001'],
      ['Higher Love', false, 'txt-higher00001'],
      ['Angel Bite (Inst.)', false, null],
    ])
  })

  it('sépare ce qui l’annonce de ce qui le suit, sans répéter le clip', () => {
    const { teasers, videos } = story()
    expect(teasers.map((v) => [v.label, v.day])).toEqual([
      ['Concept films: Day', '2026-10-31'],
      ['MV teaser #1', '2026-11-14'],
      // Le jour même, l'extrait de l'album l'annonce encore.
      ['Preview videos: Full', '2026-11-16'],
    ])
    expect(videos.map((v) => v.label)).toEqual(['MV behind the scenes'])
  })

  it('sans clip chez nous, prend celui que cite le wiki', () => {
    expect(story().wikiClip).toBeNull()
    expect(story({ clips: [] }).wikiClip?.id).toBe('mv000000001')
  })

  it('ajoute le teaser que notre robot a trouvé seul, une fois', () => {
    const teaser_url = 'https://www.youtube.com/watch?v=nouveau0001'
    const only = (url: string) => story({ release: { ...release, teaser_url: url } }).teasers
    expect(only(teaser_url).at(-1)).toEqual({ id: 'nouveau0001', label: 'Teaser', day: null })
    expect(only('https://youtu.be/teaser00001')).toHaveLength(3)
  })

  it('compte les passages jusqu’à la sortie suivante, et les victoires de ses chansons', () => {
    expect(story().stages).toHaveLength(1)
    const next = story({ nextReleaseAt: '2026-11-21T09:00:00Z' })
    expect(next.stages).toHaveLength(0)
    expect(next.wins.map(({ kst_day }) => kst_day)).toEqual(['2026-11-27'])
  })

  it('ne compte que les passages de ses chansons, quand la vidéo les nomme', () => {
    const { stages } = story({
      stages: [
        stage('oui', '2026-11-20', 'Angel Bite - TOMORROW X TOGETHER | SBS 261120 방송'),
        stage('l', '2026-11-21', "'COMEBACK' TXT - Angei Bite #엠카운트다운"),
        stage('non', '2026-11-22', '연준 (YEONJUN) - Ice Cream | Show! MusicCore'),
        stage('inconnu', '2026-11-23'),
      ],
    })
    expect(stages).toMatchObject([{ id: 'oui' }, { id: 'l' }, { id: 'inconnu' }])
  })

  it('le solo d’un membre prend ses passages, et pas ceux d’un duo du groupe', () => {
    const { stages } = story({
      release: { ...release, title: 'CHAERYEONG (ITZY) Solo Debut Album – Lovesick (2026)' },
      group: { name: 'ITZY', artist_slug: null },
      notes: { ...notes, title_tracks: ['Lovesick'], tracks: [track('Lovesick')] },
      stages: [
        stage('oui', '2026-11-20', 'Lovesick - 채령 (ITZY) | SBS 261120 방송'),
        stage('non', '2026-11-21', 'Tunnel Vision - ITZY | SBS 261121 방송'),
        stage('inconnu', '2026-11-22'),
      ],
    })
    expect(stages).toMatchObject([{ id: 'oui' }])
  })

  it('résume en quatre dates', () => {
    expect(story().milestones).toEqual([
      { kind: 'teaser', day: '2026-10-31' },
      { kind: 'release', day: '2026-11-16' },
      { kind: 'stage', day: '2026-11-20' },
      { kind: 'win', day: '2026-11-27' },
    ])
    expect(story({ notes: null, clips: [], stages: [], wins: [] }).milestones).toEqual([])
  })

  it('sans liste de titres, écarte la victoire d’une chanson plus ancienne', () => {
    const { wins } = story({ notes: { ...notes, tracks: [], title_tracks: ['Angel Bite'] } })
    expect(wins.map(({ winner_song }) => winner_song)).toEqual(['Angel Bite'])
  })

  it('sans rien du wiki, prend le clip du même jour et les victoires de la période', () => {
    const alone = story({ notes: null })
    expect(alone.clips.map(({ slug }) => slug)).toEqual(['txt-mv000000001'])
    expect(alone.wins).toHaveLength(2)
  })
})

it('le solo d’un membre ne prend ni les clips ni les passages du groupe', () => {
  // « CAN'T KILL ME » de Bailey affichait « DO IT LIKE THIS », paru le lendemain.
  const solo = { ...release, title: 'YEONJUN (TXT) Single – CAN’T KILL ME (2026)' }
  const { clips, stages, wins } = story({ release: solo, notes: null })
  expect([clips, stages, wins]).toEqual([[], [], []])
})

it('le solo d’un membre, le même jour, n’est pas un clip du groupe', () => {
  const solo = clip('solo0000001', 'YEONJUN ‘GGUM’ MV', '2026-11-16T09:00:00Z', 'member')
  expect(isClipOf(solo, release, txt, notes)).toBe(false)
})
