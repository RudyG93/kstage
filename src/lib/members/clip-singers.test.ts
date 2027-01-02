import { describe, expect, it } from 'vitest'
import { clipSingers } from './clip-singers'

const team = (...names: string[]) =>
  names.map((stage_name) => ({ stage_name, other_names: null as string[] | null }))
const SKZ = team('Bang Chan', 'Lee Know', 'Changbin', 'Hyunjin', 'Han', 'Felix', 'Seungmin', 'I.N')
const RED_VELVET = team('Seulgi', 'Irene', 'Wendy', 'Joy', 'Yeri')

// Les titres de YouTube, tels que la base les garde.
describe('qui signe un clip', () => {
  it.each([
    ["aespa GISELLE 에스파 지젤 'Love Riot' MV", team('Karina', 'Giselle'), 'Giselle'],
    ['ITZY RYUJIN "Run Away" M/V @ITZY', team('Yeji', 'Ryujin'), 'Ryujin'],
    ['ALLDAY PROJECT, TARZZAN - ‘MEDUSA’ M/V', team('Annie', 'Tarzzan'), 'Tarzzan'],
    ["Red Velvet - IRENE & SEULGI 'TILT' MV", RED_VELVET, 'Irene & Seulgi'],
    ["KISS OF LIFE 'Countdown (BELLE Solo)' MV", team('Julie', 'Belle'), 'Belle'],
    ["AB6IX (에이비식스) 이대휘 (LEE DAE HWI) 'ROSE' M/V", team('Woong', 'Daehwi'), 'Daehwi'],
    ['I.N "HALLUCINATION" | [Stray Kids : SKZ-PLAYER]', SKZ, 'I.N'],
    [
      'Stray Kids "Gone Away (한, 승민, 아이엔)(Gone Away (HAN, Seungmin, I.N))" Video',
      SKZ,
      'Han, Seungmin & I.N',
    ],
    ['JURIN ASAYA – PS118 (feat. Rapsody) | Official Music Video', team('Jurin', 'Chisa'), 'Jurin'],
    ['SOLO MARGO feat. VAL (N-ID) — ‘GUM’ OFFICIAL MV', team('Val', 'Margo'), 'Margo'],
  ])('%s', (title, members, singers) => {
    expect(clipSingers(title, members)).toBe(singers)
  })

  it.each([
    ["aespa 에스파 'Winter Song' MV", team('Winter', 'Karina')],
    ["NewJeans (뉴진스) 'Hype Boy' Official MV (HANNI ver.)", team('Hanni', 'Minji')],
    ["MCND 'ODD-VENTURE' Ι Performance Video ⚓ Ι BIC 직캠", team('Bic', 'Win')],
    ['KickFlip “hate blueberry” M/V 🫐 | Film by Donghwa', team('Donghwa', 'Keiju')],
    ["[NCT LAB] WayV 威神V 'Phantom (KUN Remix)' MV", team('Kun', 'Ten')],
    ['Gnarly (Lara of KATSEYE x Lancey Foux x Slush Puppy Remix) | KATSEYE', team('Lara', 'Megan')],
    ['BTS(방탄소년단) - 컴백홈(Come Back Home) M/V', team('V', 'RM')],
    ['Special Video 『There』 From Stray Kids in JAPAN', SKZ],
  ])('%s : le groupe', (title, members) => {
    expect(clipSingers(title, members)).toBeNull()
  })

  it('en coréen aussi, et la chanson n’est pas un nom', () => {
    const korean = (stage_name: string, name: string) => ({ stage_name, other_names: [name] })
    const svt = [korean('Jeonghan', '정한'), korean('Joshua', '조슈아'), korean('DK', '도겸')]
    const clock = "정한X조슈아 (SEVENTEEN) '12 o'clock' Official MV"
    expect(clipSingers(clock, svt)).toBe('Jeonghan & Joshua')
    // « 하늘 », le ciel, est aussi Haneul.
    const kiof = [korean('Haneul', '하늘'), korean('Belle', '벨')]
    expect(clipSingers('(MV)키스오브라이프(KISS OF LIFE)_하늘 (Sky)', kiof)).toBeNull()
    expect(clipSingers('[M/V] KISS OF LIFE(키스오브라이프)-하늘', kiof)).toBeNull()
  })

  it('une liste dont un nom nous échappe : plutôt le groupe qu’un seul d’entre eux', () => {
    const title = '[MV] OMEGA X (재한, 태동, XEN) 소년을 위로해줘! OST Part 2. "너를 다시"'
    expect(clipSingers(title, team('Jaehan', 'Taedong', 'Xen'))).toBeNull()
    const known = [
      { stage_name: 'Jaehan', other_names: ['재한'] },
      { stage_name: 'Taedong', other_names: ['태동'] },
      { stage_name: 'Xen', other_names: null },
      { stage_name: 'Kevin', other_names: null },
    ]
    expect(clipSingers(title, known)).toBe('Jaehan, Taedong & Xen')
  })

  const unit = (stage_name: string, ...other_names: string[]) => ({ stage_name, other_names })
  const EXO = [
    unit('EXO-K'),
    unit('EXO-CBX', '엑소-첸백시', '첸백시'),
    unit('EXO-SC', '세훈&찬열'),
    unit('EXO-KASE', '엑소-카이세훈'),
  ]
  it.each([
    ["EXO-CBX (첸백시) '花요일 (Blooming Day)' MV", EXO, 'EXO-CBX'],
    ["EXO-SC 세훈&찬열 'What a life' MV", EXO, 'EXO-SC'],
    ["EXO-KASE 엑소-카이세훈 'Waking Up The City' MV", EXO, 'EXO-KASE'],
    ["부석순 (SEVENTEEN) '청바지' Official MV", [unit('BSS', '부석순')], 'BSS'],
    ["TREASURE - 'MOVE (T5)' M/V", [unit('T5')], 'T5'],
    [
      "Red Velvet - IRENE & SEULGI 'Monster' MV",
      [unit('Red Velvet - Irene & Seulgi')],
      'Red Velvet - Irene & Seulgi',
    ],
    [
      'ASTRO 아스트로 문빈&산하 - WHO M/V',
      [unit('Moonbin & Sanha', '문빈&산하')],
      'Moonbin & Sanha',
    ],
  ])('une sous-unité : %s', (title, units, singers) => {
    expect(clipSingers(title, [...RED_VELVET, ...team('Kai', 'Sehun', 'Chanyeol')], units)).toBe(
      singers,
    )
  })

  it('le groupe entier, même s’il a des sous-unités', () => {
    expect(clipSingers("EXO 엑소 'Crown' MV", team('Kai', 'Sehun'), EXO)).toBeNull()
    const blue = [unit('BTOB-BLUE', '비투비-블루')]
    expect(clipSingers('[MV] BTOB(비투비) _ Blue Moon', team('Peniel'), blue)).toBeNull()
    const plus = [unit('MAMAMOO+')]
    expect(clipSingers('[MV] 마마무 (MAMAMOO) - HIP', team('Solar'), plus)).toBeNull()
    expect(clipSingers("[MV] 마마무+ (MAMAMOO+) 'GGBB'", team('Solar'), plus)).toBe('MAMAMOO+')
  })
})
