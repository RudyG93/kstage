import { describe, expect, it } from 'vitest'
import { isClumsySongName } from './song-title'
import { displaySongTitle } from './title'

// Vrais titres YouTube, relevés sur les 4 389 clips du site le 2026-12-24.
describe('un clip s’appelle par le nom de sa chanson, sans rien autour', () => {
  it.each([
    ['수호천사 Guardian Angel MV l GIRLZ ONE 7th', 'GIRLZ ONE', 'Guardian Angel'],
    ["(여자)아이들((G)I-DLE) - '화(火花)(HWAA)' Official Music Video", 'i-dle', 'HWAA'],
    [
      'The Purge (Official Video) - Jay Park, pH-1, BIG Naughty, Woodie Gochild',
      'pH-1',
      'The Purge',
    ],
    ['[Special Clip] Special Video | VICTON (빅톤) - Petal', 'VICTON', 'Petal'],
    [
      'Special Video | Apink 에이핑크 너의 모든 순간을 사랑해',
      'Apink',
      '에이핑크 너의 모든 순간을 사랑해',
    ],
    [
      '박재범 Jay Park - NEED TO KNOW (Prod. Cha Cha Malone) [Official Music Video]',
      'Jay Park',
      'NEED TO KNOW',
    ],
    [
      '[RIIZE - Boom Boom Bass] AmbiO(엠비오) ver. | Dance Performance Video',
      'AmbiO',
      'Boom Boom Bass',
    ],
    // Relevés sur les premières pages de solistes, le 2026-12-30.
    [
      '[MV] Kei(러블리즈), JOOHONEY(주헌(몬스타엑스)) _ Ride Or Die (Run On(런 온) OST Part.2)',
      'Kei',
      'Ride Or Die',
    ],
    [
      '[M/V] 윤산하(ASTRO), 아린(오마이걸) - Lovey Dovey :: 내 여자친구는 상남자(My Girlfriend is the Man) OST Part.2',
      'Yoon San Ha',
      'Lovey Dovey',
    ],
    [
      '[MV] INSEONG(인성) (SF9) _ Say I Love You(사랑한다는 말) (The Matchmakers(혼례대첩) OST Part.3)',
      'In Seong',
      'Say I Love You',
    ],
    ['휘인 _ water color | Whee In | 스페셜클립 | Special Clip', 'Whee In', 'water color'],
    ['휘인(Whee In) - SPECIAL CLIP [D-DAY]', 'Whee In', 'D-DAY'],
  ])('%s', (title, group, song) => {
    expect(displaySongTitle(title, group)).toBe(song)
  })

  it.each([
    [
      'Dr. 베베(Dr. BeBe) : la glose est le titre entier',
      "PENTAGON(펜타곤) - 'Dr. 베베(Dr. BeBe)' Official Music Video",
      'PENTAGON',
      'Dr. BeBe',
    ],
    [
      'deux langues, celle qui se lit partout',
      'TWICE "OOH-AHH하게(Like OOH-AHH)" M/V Dance Ver.',
      'TWICE',
      'Like OOH-AHH',
    ],
    [
      '« side » n’est une version que suivi de A ou B',
      'Stray Kids "부작용(Side Effects)" M/V',
      'Stray Kids',
      'Side Effects',
    ],
    [
      'le nom mêle les deux langues : on n’y touche pas',
      "BOYNEXTDOOR (보이넥스트도어) '오늘만 I LOVE YOU' Official MV",
      'BOYNEXTDOOR',
      '오늘만 I LOVE YOU',
    ],
    [
      'pas de nom latin : le coréen reste',
      '윤하(YOUNHA) - 새녘바람 Special Clip',
      'Younha',
      '새녘바람',
    ],
  ])('%s', (_, title, group, song) => {
    expect(displaySongTitle(title, group)).toBe(song)
  })

  it.each([
    ['BLACKPINK - 「How you like that -JP Ver.-」 MV', 'Blackpink', 'How you like that (JP Ver.)'],
    ['Stray Kids "Do It (Overdrive Version)" M/V', 'Stray Kids', 'Do It (Overdrive Version)'],
    ['(MV)온앤오프 (ONF)_LOVE EFFECT Japanese Version', 'ONF', 'LOVE EFFECT (Japanese Version)'],
    ['LISA - FUTW (Vixi Solo Version) (Official Music Video)', 'Lisa', 'FUTW (Vixi Solo Version)'],
  ])('garde la version, qui distingue deux clips : %s', (title, group, song) => {
    expect(displaySongTitle(title, group)).toBe(song)
  })
})

// Relevés sur les 6 425 clips du site, le 2026-12-31.
describe('les titres arrivés avec les clips des années 2010', () => {
  it.each([
    [
      'ENHYPEN',
      "ENHYPEN (엔하이픈) 'Bite Me [Japanese Ver.]' Official MV",
      'Bite Me (Japanese Ver.)',
    ],
    ['SHINee', 'SHINee -- 「Everybody ［Japanese ver.］」Music Video', 'Everybody (Japanese ver.)'],
    ['IVE', "IVE 'ELEVEN -Japanese ver.-'Music Video", 'ELEVEN (Japanese ver.)'],
    ['SF9', 'SF9  Fanfare -Japanese ver.-【OFFICIAL MUSIC VIDEO 】', 'Fanfare (Japanese ver.)'],
    ['N.Flying', "'엔플라잉 - LOVER' Special Clip", 'LOVER'],
    [
      'NAZE',
      "NAZE ｢Isn't She Lovely?｣ OFFICIAL MV | 金曜ドラマ『DREAM STAGE』【TBS】[ENG,KOR,CHS SUB]",
      "Isn't She Lovely?",
    ],
    ['BamBam', '[MV] CARRY YOU - BamBam x MINNIE', 'CARRY YOU'],
    ['BTS', 'BTS (방탄소년단) ‘Heartbeat (BTS WORLD OST)’ MV', 'Heartbeat'],
    ['Bang Ye Dam', '방예담 (BANG YEDAM) - 홀로 (스터디그룹 OST) [Music Video]', '홀로'],
    ['Heize', '[MV] Heize(헤이즈) _ Midnight(이 밤)', 'Midnight'],
    [
      'Taeyeon',
      '[지리산 OST | MV ] Part.8 태연 - 나의 작은 정원(Little Garden) (Official)',
      'Little Garden',
    ],
  ])('%s : %s', (group, title, song) => {
    expect(displaySongTitle(title, group)).toBe(song)
  })

  it('le contrôle quotidien voit ceux qui restent mal découpés', () => {
    const wrong = [
      '[지리산 OST',
      'IMAGINE(Monthly magazine) OST Part 1)',
      '2ND MINI ALBUM [Potential] Potential',
      'Special Clip',
      '(Japanese ver.)',
      '#NCT127DAY Gift Song 〈Dreams Come True〉',
    ]
    expect(wrong.filter((name) => !isClumsySongName(name))).toEqual([])
    const right = ['to the moon :)', '(UN)LUCKY BOY', 'DAY_AND', 'Happy &', 'Poet | Artist', '%%']
    expect(right.filter(isClumsySongName)).toEqual([])
  })
})
