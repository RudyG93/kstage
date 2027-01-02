import { describe, expect, it } from 'vitest'
import { accountId, parseAccounts, parseAgency, parseFandom } from './profile'

// Champs recopiés du wiki.
describe('parseAgency', () => {
  it.each([
    ['la seule', '[[Cube Entertainment]]', 'Cube Entertainment'],
    [
      'les deux qui l’accompagnent',
      '[[With US Entertainment]]<br>[[PPangStar Entertainment]]',
      'With US Entertainment · PPangStar Entertainment',
    ],
    [
      'celle d’aujourd’hui, pas les anciennes (THE BOYZ)',
      "{{small|'''South Korea:'''}}<br>[[78 RECORDS]] {{small|(2026–present)}}<br>[[ONE HUNDRED]] {{small|(2024–2026)}}<br>[[IST Entertainment]] {{small|(2021–2024)}}<br> {{small|'''Japan:'''}}<br>{{WP|en|Universal Music Japan}} {{small|(2019–present)}}",
      '78 RECORDS',
    ],
    [
      'pas les distributeurs étrangers (IVE)',
      "'''KR:''' <br>[[Starship Entertainment]]<br> '''International:''' <br>{{WP|en|Columbia Records}} <br> '''JP:''' <br>[[w:c:jpop:AMUSE|AMUSE]] {{small|(2022–present)}}",
      'Starship Entertainment',
    ],
    [
      'la même chose, pays entre parenthèses (Seventeen)',
      '[[Pledis Entertainment]] {{small|(South Korea; 2015–present)}}<br>[[wikipedia:Geffen Records|Geffen Records]] {{small|(USA; 2021–present)}}',
      'Pledis Entertainment',
    ],
    [
      'pays sur une seule ligne (POW)',
      "'''KR:''' [[GRID Entertainment]] '''US:''' Transparent Arts '''JP:''' 22 Label",
      'GRID Entertainment',
    ],
    [
      'un distributeur sans pays (NCT WISH)',
      '[[SM Entertainment]]<br>{{WP|en|Avex Trax}}',
      'SM Entertainment',
    ],
    [
      'une page d’un autre wiki coréen (Yves)',
      '[[w:c:khiphop:Paix Per Mil|Paix Per Mil]] {{small|(2024–present)}}<br>[[GOLDEN MOON]] {{Small|(2024–present)}}<br>[[BlockBerryCreative]] {{small|(2017–2023)}}',
      'Paix Per Mil · GOLDEN MOON',
    ],
    [
      'les noms restent séparés (FANTASY BOYS)',
      '[[PocketDol Studio]]<br>[[M25]]<br>[[KISS Entertainment]] {{small|(Japan)}}',
      'PocketDol Studio · M25',
    ],
    [
      'à l’étranger, s’il n’a plus qu’elle (Handong)',
      "'''CN:''' <br>[[L!GHTING]] {{small|(2025-present)}} <br>Show City Times {{small|(former)}} <br>'''KR:''' <br>[[Dreamcatcher Company]] {{small|(2016–2025)}}",
      'L!GHTING',
    ],
    [
      'un lien ordinaire vers Wikipédia (Jackson Wang)',
      '[https://en.wikipedia.org/wiki/Roc_Nation Roc Nation] {{small|(2026-present)}}<br>[[w:c:cpop:88rising|88rising]] {{small|(2019–present, U.S.A)}} <br>[[w:c:cpop:TEAM WANG|TEAM WANG]] {{small|(2017–present)}}',
      'TEAM WANG',
    ],
    ['un nom entre crochets (HONEYZ)', '[[Accelers|Project [ i ]]]', 'Project [ i ]'],
  ])('%s', (_, raw, expected) => expect(parseAgency(raw)).toBe(expected))

  it.each([
    ['toutes finies (Tzuyu)', '[[JYP Entertainment]] {{small|(2015–2026)}}'],
    [
      'pas encore connue (ViVi)',
      "''Unrevealed agency'' {{small|(2025–present)}}<br>[[CTDENM]] {{small|(2023–2024)}}",
    ],
    ['champ vide', '  '],
    [
      'un distributeur resté là après elle (U-KISS)',
      '[[NH Media]] {{small|(South Korea; 2008–2021)}}<br>Avex Trax {{small|(Japan)}}',
    ],
  ])('aucune : %s', (_, raw) => expect(parseAgency(raw)).toBeNull())

  it('un groupe séparé garde la dernière (IZ*ONE)', () => {
    const raw =
      '[[Off The Record Entertainment]] {{small|(Korea; 2018–2021)}}<br>[[Vernalossom]] {{small|(Japan; 2018–2021)}}'
    expect(parseAgency(raw)).toBeNull()
    expect(parseAgency(raw, true)).toBe('Off The Record Entertainment')
  })
})

describe('parseFandom', () => {
  it.each([
    ['LUNÉ (루네)', 'LUNÉ', false],
    ['iNNIT(이닛)', 'iNNIT', false],
    ['Takusan {{small|(KR: 타쿠상; JP: たくさん)}}', 'Takusan', false],
    ['42 (사이) "SAI"', '42', false],
    ['eye=sy<ref>[https://www.instagram.com/p/DMhm/ @cosmosy_ig]</ref>', 'eye=sy', false],
    ['WeU &bull; We.U', 'WeU', false],
    ['JayEffect / JWalkerz', 'JayEffect', false],
    // Le nom change, et la fiche garde l'ancien.
    ['LOCKETS {{small|(current)}}<br>VLIGHT {{small|(former)}}', 'LOCKETS', true],
    ['DANITY {{small|(2019–2024)}}<br>FLOWD (플로디) {{small|(2024–present)}}', 'FLOWD', true],
  ])('%s', (raw, name, isSure) => expect(parseFandom(raw)).toEqual({ name, isSure }))

  it.each(['', '| origin = Seoul', 'South Korea', 'Embio )}}'])('« %s » n’en est pas un', (raw) => {
    expect(parseFandom(raw)).toBeNull()
  })
})

describe('parseAccounts', () => {
  const urls = (raw: string) =>
    Object.fromEntries([...parseAccounts(raw)].map(([site, { url }]) => [site, url]))

  it('le coréen et l’officiel d’abord (THE BOYZ, Baekhyun)', () => {
    expect(
      urls(
        "'''JP:''' {{X|THEBOYZJAPAN}}<br>'''KR:''' {{Facebook|officialTHEBOYZ}}{{X|WE_THE_BOYZ}}{{Sup|(Member)}}{{X|officl_theboyz}}{{Sup|(Official)}}{{YouTube@|theboyzofficial}}",
      ),
    ).toEqual({
      twitter: 'https://twitter.com/officl_theboyz',
      facebook: 'https://www.facebook.com/officialTHEBOYZ',
      youtube: 'https://www.youtube.com/@theboyzofficial',
    })
    expect(urls('{{YouTube|UCUyr5000laFgF79tWJB3rXQ}}{{TikTok|IVE.official}}')).toEqual({
      youtube: 'https://www.youtube.com/channel/UCUyr5000laFgF79tWJB3rXQ',
      tiktok: 'https://www.tiktok.com/@ive.official',
    })
  })

  it('« {{small|…}} » autour d’un pays, et le compte ouvert en changeant d’agence (VIVIZ)', () => {
    const raw =
      "{{small|'''South Korea:'''}} {{TikTok|viviz_offcl}}{{sup|(first)}}<br>{{TikTok|ehsbuj_official}}{{sup|(second)}}<br>{{small|'''Japan:'''}} {{Twitter|viviz_japan}}"
    expect(urls(raw)).toEqual({
      tiktok: 'https://www.tiktok.com/@ehsbuj_official',
      // Faute de mieux, le japonais.
      twitter: 'https://twitter.com/viviz_japan',
    })
    expect(parseAccounts(raw).get('tiktok')?.ids).toEqual(['viviz_offcl', 'ehsbuj_official'])
  })

  it('qui peut le représenter, et qui ne le peut pas (TWICE, IU, BLACKPINK)', () => {
    const twice = "'''KR:''' {{Instagram|twicetagram}}<br>'''JP:''' {{Instagram|jypetwice_japan}}"
    expect(parseAccounts(twice).get('instagram')).toEqual({
      url: 'https://www.instagram.com/twicetagram',
      ids: ['twicetagram'],
      others: ['jypetwice_japan'],
    })
    const iu =
      '{{Instagram|iu_edamofficial}}<sup>(Off.)</sup>{{Instagram|dlwlrma}}<sup>(Per.)</sup>'
    expect(parseAccounts(iu).get('instagram')?.ids).toEqual(['iu_edamofficial', 'dlwlrma'])
    // BLACKPINK : le compte de ses membres, pas celui de l'équipe.
    const blackpink =
      '{{Twitter|ygofficialblink}}{{sup|(Staff)}}{{Twitter|BLACKPINK}}{{sup|(Mem.)}}'
    expect(parseAccounts(blackpink).get('twitter')).toEqual({
      url: 'https://twitter.com/BLACKPINK',
      ids: ['blackpink'],
      others: ['ygofficialblink'],
    })
  })

  it.each([
    ['https://www.tiktok.com/@aespa_official?lang=fr', 'aespa_official'],
    ['https://www.instagram.com/IVE.Official/', 'ive.official'],
    ['https://www.facebook.com/people/Say-My-Name/61563845256293/', '61563845256293'],
    ['https://www.facebook.com/profile.php?id=61575401744049', '61575401744049'],
  ])('%s', (url, id) => expect(accountId(url)).toBe(id))
})
