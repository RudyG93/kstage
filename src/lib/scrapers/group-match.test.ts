import { describe, it, expect } from 'vitest'
import {
  isNamesake,
  isSameArtistName,
  matchesGroup,
  mentionsArtist,
  namesSoloist,
  normalize,
  withinOneEdit,
} from './group-match'

describe('normalize', () => {
  it('lowercase + strip ponctuation/espaces', () => {
    expect(normalize('aespa - Whiplash (Official M/V)')).toBe('aespawhiplashofficialmv')
  })

  it('plie les accents — é précomposé et é décomposé donnent la même clé (APT., 2026-07-13)', () => {
    // La chaîne de ROSÉ titre avec un é DÉCOMPOSÉ (e + U+0301, style macOS).
    expect(normalize('Rosé')).toBe('rose')
    expect(normalize('Rosé')).toBe('rose')
  })

  it('garde les caractères Unicode (hangul)', () => {
    expect(normalize('에스파')).toBe('에스파')
  })

  it('chaîne vide → vide', () => {
    expect(normalize('')).toBe('')
    expect(normalize('---')).toBe('')
  })
})

describe('matchesGroup', () => {
  it('aespa : variantes courantes', () => {
    expect(matchesGroup("aespa 'Whiplash' MV", 'aespa')).toBe(true)
    expect(matchesGroup('AESPA - Whiplash', 'aespa')).toBe(true)
    expect(matchesGroup('Karina (aespa) - solo stage', 'aespa')).toBe(true)
    expect(matchesGroup("SMTOWN | aespa 에스파 'Supernova' MV", 'aespa')).toBe(true)
  })

  it('aespa NE match PAS un MV BABYMONSTER (même agence YG, sans rapport)', () => {
    expect(matchesGroup('BABYMONSTER - DRIP M/V', 'aespa')).toBe(false)
  })

  it('i-dle (group.name réel en DB) : "idle" est inclus dans "gidle"', () => {
    // normalize("i-dle") = "idle", normalize("(G)I-DLE 'Klaxon' MV") = "gidleklaxonmv"
    // → "gidleklaxonmv".includes("idle") = true car "g[idle]klaxonmv".
    expect(matchesGroup("(G)I-DLE 'Klaxon' Official MV", 'i-dle')).toBe(true)
    expect(matchesGroup('IDLE - Tomboy', 'i-dle')).toBe(true)
    expect(matchesGroup("(여자)아이들 - 'Klaxon' Official Music Video", 'i-dle')).toBe(false)
    // un MV d'un autre groupe ne mentionne pas "idle"
    expect(matchesGroup('aespa Whiplash MV', 'i-dle')).toBe(false)
  })

  it('BABYMONSTER : variantes case + hangul en parenthèses', () => {
    expect(matchesGroup("BABYMONSTER (베이비몬스터) 'DRIP' M/V", 'BABYMONSTER')).toBe(true)
    expect(matchesGroup("babymonster 'BATTER UP' M/V", 'BABYMONSTER')).toBe(true)
  })

  it('ILLIT : tolère le nom dans la description plutôt que le titre', () => {
    expect(matchesGroup("'Magnetic' M/V — first single from ILLIT", 'ILLIT')).toBe(true)
  })

  it('ignore le crédit de featuring entre parenthèses (anti-misattribution)', () => {
    // Le MV est de LE SSERAFIM, pas de BTS : « of BTS » est dans le crédit invité.
    const title = "LE SSERAFIM (르세라핌) 'SPAGHETTI (feat. j-hope of BTS)' OFFICIAL MV"
    expect(matchesGroup(title, 'BTS')).toBe(false)
    expect(matchesGroup(title, 'Le Sserafim')).toBe(true)
    // Une parenthèse non-featuring (nom hangul) reste prise en compte.
    expect(matchesGroup('Karina (aespa) - solo stage', 'aespa')).toBe(true)
  })

  it('alias de rebrand : NOWZ (nom DB) matche ses MVs titrés NOWADAYS et vice-versa', () => {
    // Le groupe est stocké « NOWZ » mais tous ses MVs YouTube sont titrés
    // « NOWADAYS(나우어데이즈) '…' Official Music Video ». Sans alias, les futurs
    // MVs ne s'auto-attribueraient plus (piège nom↔matching, 2026-07-14).
    const title = "NOWADAYS(나우어데이즈) 'Let's get it' Official Music Video"
    expect(matchesGroup(title, 'NOWZ')).toBe(true)
    expect(matchesGroup(title, 'NOWADAYS')).toBe(true)
    // Bidirectionnel : un titre « NOWZ » matcherait aussi le nom NOWADAYS.
    expect(matchesGroup("NOWZ 'X' MV", 'NOWADAYS')).toBe(true)
    // Un MV sans rapport ne matche pas NOWZ.
    expect(matchesGroup('aespa Whiplash MV', 'NOWZ')).toBe(false)
  })

  it('groupName falsy → false (anti-faux-positif)', () => {
    expect(matchesGroup('aespa Whiplash MV', '')).toBe(false)
    expect(matchesGroup('aespa Whiplash MV', null)).toBe(false)
    expect(matchesGroup('aespa Whiplash MV', undefined)).toBe(false)
  })

  it('groupName qui normalise en vide → false', () => {
    expect(matchesGroup('aespa Whiplash MV', '---')).toBe(false)
    expect(matchesGroup('aespa Whiplash MV', '   ')).toBe(false)
  })
})

describe('stripHashtags (garde cross-artiste, audit prod 2026-07-03)', () => {
  it("n'attribue pas un MV d'un autre artiste via un hashtag de label", () => {
    // Titre réel : MV de UAU sur la chaîne Dreamcatcher Company, attribué à
    // Dreamcatcher par « #Dreamcatcher_UAU » avant le fix.
    const title =
      "유아유(UAU) 'GENE' MV #유아유 #UAU #Dreamcatcher_UAU #2nd_Mini_Album #Playlist #Your_Youth #GENE"
    expect(matchesGroup(title, 'Dreamcatcher')).toBe(false)
    expect(matchesGroup(title, 'UAU')).toBe(true)
  })

  it('matche toujours un groupe présent dans le titre éditorial', () => {
    expect(matchesGroup("aespa 에스파 'Whiplash' MV #aespa #Whiplash", 'aespa')).toBe(true)
    expect(matchesGroup("Dreamcatcher(드림캐쳐) 'JUSTICE' MV", 'Dreamcatcher')).toBe(true)
  })
})

describe('repli hashtag exact (chaînes officielles qui titrent en hashtag)', () => {
  it('accepte un hashtag strictement égal au nom du groupe', () => {
    expect(matchesGroup("#ENHYPEN (#엔하이픈) 'Knife' Official MV", 'ENHYPEN')).toBe(true)
    expect(matchesGroup("#Loossemble (루셈블) 'Girls' Night' MV", 'Loossemble')).toBe(true)
  })

  it("rejette un hashtag composé contenant le nom (tag maison d'un autre artiste)", () => {
    expect(
      matchesGroup("유아유(UAU) 'GENE' MV #유아유 #UAU #Dreamcatcher_UAU", 'Dreamcatcher'),
    ).toBe(false)
  })
})

describe('withinOneEdit', () => {
  it('typo réelle du carrd : Heart2Hearts ↔ Hearts2Hearts (1 insertion)', () => {
    expect(withinOneEdit('heart2hearts', 'hearts2hearts')).toBe(true)
  })
  it('égalité et substitution unique', () => {
    expect(withinOneEdit('babymonster', 'babymonster')).toBe(true)
    expect(withinOneEdit('babymonster', 'babymonstar')).toBe(true)
  })
  it('rejette au-delà d’une édition', () => {
    expect(withinOneEdit('hearts2hearts', 'heart2heart')).toBe(false)
    expect(withinOneEdit('ateez', 'aespa')).toBe(false)
  })
})

// Variantes typographiques repliées par NFKD (nuit 2026-08-21) : chacune
// correspond à un MV réellement raté en prod avant le passage NFD → NFKD.
describe('matchesGroup — variantes typographiques (NFKD)', () => {
  it('capitales mathématiques stylisées', () => {
    expect(matchesGroup("𝗩𝟴 'singasong' Official MV", 'V8')).toBe(true)
    expect(matchesGroup('𝗕𝗔𝗕𝗬𝗠𝗢𝗡𝗦𝗧𝗘𝗥 - SHEESH M/V', 'BABYMONSTER')).toBe(true)
  })
  it('pleine chasse (fullwidth)', () => {
    expect(matchesGroup("ＡＥＳＰＡ 'Whiplash' MV", 'aespa')).toBe(true)
  })
  it("n'élargit pas le matching à un autre groupe", () => {
    expect(matchesGroup("𝗩𝟴 'singasong' Official MV", 'V9')).toBe(false)
  })
})

describe('matchesGroup — le nom en mots entiers (clips d’autres artistes relevés le 2026-12-24)', () => {
  it.each([
    ['SISTAR(씨스타) - Give It To Me (HD Music Video)', 'IVE'],
    ['[MV] 주영(Jooyoung) - Dive', 'IVE'],
    ['[MV] 정기고(JUNGGIGO)_ACROSS THE UNIVERSE', 'IVE'],
    ['[Special Clip] 몬스타엑스 (MONSTA X) - DEBUT 6th Anniversary Message', 'IVE'],
  ])('%s n’est pas un clip d’%s', (title, group) => {
    expect(matchesGroup(title, group)).toBe(false)
  })
  it.each([
    ["IVE 아이브 'REBEL HEART' MV", 'IVE'],
    ['[MV] 마마무MAMAMOO - 하나,둘,셋 어이!', 'Mamamoo'],
    ["KISS OF LIFE 'Sticky' MV", 'KISS OF LIFE'],
    ['GIRLZ*ONE 7th Single', 'GIRLZ ONE'],
    ['H1-KEY(하이키) - 건물 사이에 피어난 장미', 'H1-KEY'],
  ])('%s est bien de %s', (title, group) => {
    expect(matchesGroup(title, group)).toBe(true)
  })
})

describe('mentionsArtist (matching par mots entiers)', () => {
  it('matche un nom en un mot ou en plusieurs', () => {
    expect(
      mentionsArtist('[안방1열 풀캠4K] 웨이션브이 (WayV FullCam) @SBS Inkigayo 260816', 'WayV'),
    ).toBe(true)
    expect(mentionsArtist('더윈드(The Wind) - Party Like A Rock Star', 'The Wind')).toBe(true)
    expect(
      mentionsArtist("[MCD Summer Camp] 소녀시대 (Girls' Generation) - PARTY", "Girls' Generation"),
    ).toBe(true)
  })

  it('refuse un fragment de mot', () => {
    // Le live-stream contient « LIVE » : « ive » n'est pas un mot du titre.
    expect(mentionsArtist('[LIVE] KPOP LIVE STREAM | 쇼! 음악중심', 'IVE')).toBe(false)
  })

  it('refuse un nom court recollé depuis deux mots (« I\u2019ve » → i + ve)', () => {
    expect(
      mentionsArtist("woosoohyun - I've been in love | Show! MusicCore | MBC260801", 'IVE'),
    ).toBe(false)
    expect(mentionsArtist('IVE (아이브) - REBEL HEART @SBS Inkigayo 260816', 'IVE')).toBe(true)
  })

  it('accepte un alias fourni par l\u2019appelant', () => {
    expect(mentionsArtist('정은지 - 파도 #엠카운트다운 EP.942', 'Apink', ['정은지'])).toBe(true)
  })
})

describe('isSameArtistName', () => {
  it('accepte l’égalité et les variantes typographiques', () => {
    expect(isSameArtistName('aespa', 'aespa')).toBe(true)
    expect(isSameArtistName('Kiss of Life', 'KISS OF LIFE')).toBe(true)
    expect(isSameArtistName('Rosé', 'ROSÉ')).toBe(true)
  })

  it('accepte un nom purement coréen, par groups.name_aliases', () => {
    expect(isSameArtistName('StelLive', '스텔라이브')).toBe(false)
    expect(isSameArtistName('StelLive', '스텔라이브', ['스텔라이브'])).toBe(true)
  })

  it('accepte TXT par son alias', () => {
    expect(
      isSameArtistName('TXT', 'TOMORROW X TOGETHER', ['투모로우바이투게더', 'TOMORROW X TOGETHER']),
    ).toBe(true)
  })

  it('accepte une inclusion dans les deux sens', () => {
    expect(isSameArtistName('i-dle', '(G)I-DLE')).toBe(true)
    expect(isSameArtistName('GENBLUE', 'GENBLUE幻藍小熊')).toBe(true)
  })

  it('refuse un artiste sans rapport — la classe de bug WEi / « Weird Al »', () => {
    expect(isSameArtistName('WEi', '"Weird Al" Yankovic')).toBe(false)
    expect(isSameArtistName('IVE', 'Sistar')).toBe(false)
  })

  it('refuse quand un des deux noms est vide après normalisation', () => {
    expect(isSameArtistName('', 'aespa')).toBe(false)
    expect(isSameArtistName('aespa', '!!!')).toBe(false)
  })

  it('ignore un alias vide sans tout faire matcher', () => {
    expect(isSameArtistName('WEi', '"Weird Al" Yankovic', ['', '   '])).toBe(false)
  })
})

describe('namesSoloist : le nom entier, pas la fin d’un autre (titres du 2026-12-30)', () => {
  it.each([
    ['Minho', 'Make it hot - 민호 (MINHO) | SBS 260913 방송'],
    ['Minho', "'COMEBACK' 민호(MINHO) - Make it hot #엠카운트다운 EP.945 | Mnet"],
    ['Jisoo', 'JISOO (지수) - ADDICTED | Show! MusicCore | MBC261107방송'],
    ['Mashiro', 'HOTLINE (Feat. BOBBY) – MASHIRO [THE SHOW] 260901 방송'],
    ['Sung Han Bin', 'UNDEAD – SUNGHANBIN [THE SHOW] 261020 방송'],
    ['Baek A Yeon', 'Baek Ayeon (백아연) - LISTEN (들어봐) | Show! MusicCore'],
    ['Jay Park', 'FLIRTY - DAYOUNG X JAY PARK [뮤직뱅크/Music Bank]'],
    ['Jisoo', "[안방1열 풀캠4K] 지수 'ADDICTED' (JISOO FullCam) @SBS Inkigayo"],
    ['Jung Kook', "정국 (Jung Kook) 'Seven (feat. Latto)' Official MV"],
  ])('%s chante « %s »', (name, title) => {
    expect(namesSoloist(title, [name])).toBe(true)
  })
  it.each([
    ['Minho', 'JANG MINHO (장민호) - To Life, My Friend (인생이란 친구에게) | Show! MusicCore'],
    ['Minho', "[안방1열 풀캠4K] 장민호 '산, 삶' (JANG MIN HO 'Mountain, Life' FullCam)"],
    ['Jin', 'PARK WOO JIN (박우진) - STAMINA | Show! MusicCore | MBC261017방송'],
    ['Jin', 'Jeon Yu-jin (전유진) - Adios (아디오스) | Show! MusicCore'],
    ['Yeji', "[안방1열 풀캠4K] 이예지 'Critical Love' (Lee YeJi FullCam) @SBS Inkigayo"],
    ['Jisoo', "[안방1열 풀캠4K] 이지수 'MISMATCH' (LEE JISOO FullCam) @SBS Inkigayo"],
    ['Kyu', 'PARK HYUN KYU (박현규) - Rainfall (소나기) | Show! MusicCore'],
    ['Crush', '[COMEBACK] 에스투잇 (S2IT) - Blue Crush l Show Champion l EP.611'],
    ['V', "LE SSERAFIM (르세라핌) 'CRAZY' OFFICIAL M/V"],
    ['Jay', 'JAY PARK (박재범) - Taxi Blurr | Show! MusicCore'],
    ['New', 'TWS (투어스) - New Rules #엠카운트다운'],
  ])('%s ne chante pas « %s »', (name, title) => {
    expect(namesSoloist(title, [name])).toBe(false)
  })
  it('un nom coréen reste un mot entier : 민호 n’est pas 장민호', () => {
    expect(namesSoloist('산, 삶 - 장민호 | SBS', ['Minho', '민호'])).toBe(false)
    expect(namesSoloist('Forever July - 선미 | SBS', ['Sunmi', '선미'])).toBe(true)
  })
  it('l’auteur d’une chanson reprise n’est pas sur scène', () => {
    const cover = '너 없인 안 된다 (원곡: BTOB) – Play.List [THE SHOW] 261006 방송'
    expect(mentionsArtist(cover, 'BtoB')).toBe(false)
  })
})

describe('isNamesake : même prénom, autre famille', () => {
  it.each([
    [
      'JinSoul',
      '진솔',
      'Jeong Jinsol',
      '어서와 — 이진솔 (에이프릴) "I was wrong" Official Video',
      true,
    ],
    [
      'JinSoul',
      '진솔',
      'Jeong Jinsol',
      '어서와 — 진솔 (이달의 소녀) "시간은" Official Video',
      false,
    ],
    ['Soyeon', '소연', 'Jeon Soyeon', "전소연 - 'Jelly' Official Music Video", false],
    ['Hayoung', '하영', 'Oh Hayoung', '[MV] 제아, 오하영, 서은광 _ With A Song', false],
    ['BM', '비엠', 'Matthew Kim', "BM - 'Freak' MV", false],
  ])('%s (%s, %s) : « %s »', (name, korean, realName, title, expected) => {
    expect(isNamesake(title, [name, korean], realName)).toBe(expected)
  })
})
