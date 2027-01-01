import { describe, expect, it } from 'vitest'
import { foreignNames, koreanNames, personNames } from './names'

// Les lignes sont celles du wiki, le 2 janvier 2027.
const infobox = (lines: string) => `{{Infobox musical artist\n| name = X\n${lines}\n}}\n'''X''' is`

describe('les autres noms d’un groupe', () => {
  it.each([
    ['| hangul = 에이비식스<br>브랜뉴보이즈 {{small|(pre-debut)}}', ['에이비식스']],
    [
      '| hangul = 트라이비<br>라이언걸즈 {{small|(pre-debut)}}<br>트라이앵글 {{small|(pre-debut)}}',
      ['트라이비'],
    ],
    [
      '| hangul = 캐치더영<br>도용 {{small|(other)}}<br>에버모어더영 {{small|(former)}}',
      ['캐치더영'],
    ],
    ['| hangul = A2O 메이 &bull; 에이투오 메이', ['A2O 메이', '에이투오 메이']],
    // La transcription ne sert à personne.
    [
      '| hangul = 키스 오브 라이프\n| roman = Kiseu obeu raipeu {{small|(KO)}}<br>Kisuoburaifu',
      ['키스 오브 라이프'],
    ],
    ['| hangul = 미완소년\n| hnaja = 未完少年', ['미완소년', '未完少年']],
    // Un champ vide ne déborde pas sur le suivant.
    ['| hangul =\n| origin = Seoul, South Korea', []],
    ['| hangul = 에이엔 )}}', ['에이엔']],
    ['| hangul = (여자)아이들', ['(여자)아이들']],
  ])('%s', (lines, names) => {
    expect(koreanNames(infobox(lines))).toEqual(names)
  })

  it('ceux du Japon sont à part', () => {
    const page = infobox('| hangul = 카드\n| katakana = カード')
    expect([koreanNames(page), foreignNames(page)]).toEqual([['카드'], ['カード']])
  })
})

describe('les autres noms d’une personne', () => {
  it.each([
    [
      "{{For|other people known as 'Lee Know'|Lino}}\n\n'''Lee Know''' (Korean: 리노; Japanese: リノ) is a South Korean singer",
      ['리노', 'リノ'],
    ],
    ["'''Gaeul''' (가을) is a South Korean singer, rapper", ['가을']],
    ["'''V''' (뷔) is a South Korean singer-songwriter", ['뷔']],
    ["'''An Yujin''' (안유진; or simply '''Yujin''') is a South Korean singer", ['안유진']],
    [
      "'''Kazuha''' (Korean: 카즈하; Japanese: 一葉/カズハ) is a Japanese singer",
      ['카즈하', '一葉', 'カズハ'],
    ],
    [
      "'''Minnie''' (Korean: 민니; Japanese: ミンニ; Thai: มินนี่) is a Thai singer",
      ['민니', 'ミンニ', 'มินนี่'],
    ],
    [
      "'''Xiaoting''' (샤오팅), also known by her full name '''Shen Xiaoting''' (Korean: 션샤오팅; Chinese: 沈小婷; Japanese: シェン・シャオティン), is a Chinese singer.",
      ['샤오팅', '션샤오팅', '沈小婷', 'シェン・シャオティン'],
    ],
    // Une page d'homonymes ne parle de personne.
    ["{{Disambig}}\n'''Karina''' (카리나) may refer to:\n* [[Karina (aespa)|Karina]] is", []],
    ["'''Hart''' is an American singer. She sang 사랑 (love).", []],
  ])('%s', (wikitext, names) => {
    expect(personNames(wikitext)).toEqual(names)
  })

  it('son état civil aussi, après son nom de scène', () => {
    const page =
      "{{Infobox person\n| name = Lee Know\n| birth_name = Lee Min-ho (이민호)\n| fandom = {{WP|ko|스테이}}\n}}\n'''Lee Know''' (Korean: 리노) is a singer"
    expect(personNames(page)).toEqual(['리노', '이민호'])
  })

  it('pas le titre d’une vidéo citée en note', () => {
    const page =
      "{{Infobox person\n| birth_name = Thomas Chanelle Moon (토마스샤넬문)<ref>[https://youtu.be/EmU8fyvw8EQ ＂아이돌은 먼 꿈같아서...＂ | 샤넬]</ref>\n}}\n'''Chanelle Moon''' (샤넬문) is a singer"
    expect(personNames(page)).toEqual(['샤넬문', '토마스샤넬문'])
  })
})
