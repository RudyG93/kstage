import { describe, expect, it } from 'vitest'
import { countKnown } from './cast'
import { bestTicketUrl, koreanCity, venueName } from './places'
import { groupOfDuo, judge, mentions, showName, type Act } from './recognize'

// Titres et distributions relevés sur KOPIS le 2026-12-28, tels quels.
const act = (
  name: string,
  members: string[] = [],
  aliases: string[] = [],
  is_solo = false,
): Act => ({
  id: name,
  name,
  name_aliases: aliases,
  is_solo,
  members: members.map((real_name) => ({ stage_name: real_name, real_name })),
})
const cast = (text = '') => ({
  venue: '',
  ticketUrls: [],
  cast: text.replace(/ 등$/, '').split(', ').filter(Boolean),
  castIsCut: text.endsWith(' 등'),
})

const ONF = act('ONF', ['Lee Seungjoon', 'Mizuguchi Yuto', 'Park Minkyun', 'Shim Jaeyoung'])
const HIGHLIGHT = act('Highlight', ['Yoon Dujun', 'Yang Yoseob', 'Lee Gikwang'], ['하이라이트'])
const EUNJI = act('Eunji', ['Jeong Eunji'], [], true)
const DK: Act = {
  ...act('DK', [], ['디케이'], true),
  members: [{ stage_name: 'DK', real_name: 'Kim Donghyuk' }],
}
const NFLYING = act('N.Flying', ['Lee Seunghyub', 'Cha Hoon', 'Kim Jaehyun'], ['엔플라잉'])

describe('judge : qui joue vraiment', () => {
  it.each([
    ['ATEEZ WORLD TOUR: ZERO TO ALL [인천]', act('ATEEZ'), ''],
    ['마마무 WORLD TOUR: 4WARD FINALE in SEOUL', act('Mamamoo', [], ['마마무']), ''],
    ['캣츠아이 첫 단독 내한공연 [서울]', act('KATSEYE', [], ['캣츠아이']), ''],
    ['GENUS LIVE IN SEOUL: RUSH WEEK', act('GENUS'), ''],
    ['PENTAGON 10th Anniversary Tour: 101010: 010101 [서울 (앵콜) ]', act('PENTAGON'), ''],
    ['XLOV TOUR, L: (O) v or (X) [서울]', act('XLOV'), ''],
    ['롤링32주년 기념공연, Hi-Fi Un!corn LIVE: TURN THE PAGE', act('Hi-Fi Un!corn'), ''],
    ['Rolling Quartz x ChRocktikal: ONE LOUD NEW YEAR', act('ChRocktikal'), ''],
    ['First Track #1 AxMxP & LUCY [부산]', act('AxMxP'), ''],
    ['First Track #1 LUCY & N.Flying [부산]', NFLYING, ''],
    ['Awesome Stage: SF9', act('SF9'), ''],
    ['CITY OF ONF : DAY and NIGHT', ONF, '박민균, 이창윤, 김효진, 심재영, 미즈구치 유토, 이승준'],
    ['JEONG EUNJI SOLO CONCERT: SUMMER, I: 다시, 여름 [서울 (앵콜) ]', EUNJI, '정은지'],
  ])('%s', (title, artist, people) => {
    expect(judge(title, artist, cast(people))).toBe('yes')
  })

  it.each([
    ['le titre du concert d’un autre', '터치드 (TOUCHED) 단독 콘서트: HIGHLIGHT Ⅴ', HIGHLIGHT, ''],
    ['un mot dans une phrase', 'KWANGMIN Solo Concert: We on the moon', act('Moon'), '조광민 등'],
    ['un soliste que rien ne confirme', 'EUNJI CONCERT: HELLO', EUNJI, ''],
    // Le DK de December s'appelle 한대규 : ses consonnes, « d k », passaient pour les nôtres.
    ['un sigle n’est pas un prénom', '아모르 콘서트: DK (디셈버)', DK, '한대규'],
    ['un homonyme : aucun membre à nous', 'HIGHLIGHT LIVE', HIGHLIGHT, '김철수, 박영희'],
  ])('à vérifier, jamais publié : %s', (_, title, artist, people) => {
    expect(judge(title, artist, cast(people))).toBe('doubt')
  })

  it.each([
    ['EXO-KASE Fancon Tour: SILENT CITY [서울]', act('EXO')],
    ['SUPER JUNIOR-D&E LIVE TOUR', act('JUNIOR')],
    ['CNBLUE LIVE, 에바뛰콘', act('IVE')],
    ['김장훈 신년콘서트 [오산]', act('J-Hope')],
  ])('%s ne parle pas de lui', (title, artist) => {
    expect(mentions(title, artist)).toBe(false)
    expect(judge(title, artist, cast())).toBeNull()
  })
})

it('countKnown rapproche le nom coréen du nom latin, quelle que soit l’orthographe', () => {
  const cast = ['김용선', '문별이', '정휘인', '안혜진', '차훈', '이현서']
  const ours = ['Kim Yongseon', 'Moon Byeol-yi', 'Jeong Hwi-in', 'Ahn Hyejin', 'Cha Hoon']
  expect(countKnown(cast, [...ours, 'Lee Hyunseo', null])).toBe(6)
  // « 유토 », une seule consonne : trop peu pour désigner quelqu'un.
  expect(countKnown(['미즈구치 유토'], ['Adachi Yuto'])).toBe(0)
  expect(countKnown(['김종인', '오세훈'], ours)).toBe(0)
})

it.each([
  ['ATEEZ WORLD TOUR: ZERO TO ALL [인천]', act('ATEEZ'), 'ZERO TO ALL'],
  ['IVE WORLD TOUR: SHOW WHAT I AM (앵콜)', act('IVE'), 'SHOW WHAT I AM (Encore)'],
  ['JEONG EUNJI SOLO CONCERT: SUMMER, I: 다시, 여름', EUNJI, 'SUMMER, I: 다시, 여름'],
  ['XLOV TOUR, L: (O) v or (X) [서울]', act('XLOV'), 'L: (O) v or (X)'],
  ['롤링32주년 기념공연, Hi-Fi Un!corn LIVE: TURN THE PAGE', act('Hi-Fi Un!corn'), 'TURN THE PAGE'],
  ['Awesome Stage: SF9', act('SF9'), 'Awesome Stage: SF9'],
  ['CITY OF ONF : DAY and NIGHT', ONF, 'CITY OF ONF : DAY and NIGHT'],
  ['First Track #1 LUCY & N.Flying [부산]', NFLYING, 'First Track #1 LUCY & N.Flying'],
  [
    'Rolling Quartz x ChRocktikal: ONE LOUD NEW YEAR',
    act('ChRocktikal'),
    'Rolling Quartz x ChRocktikal: ONE LOUD NEW YEAR',
  ],
])('showName : %s', (title, artist, expected) => {
  expect(showName(title, artist)).toBe(expected)
})

it('koreanCity : la ville, et rien pour un concert joué au Japon', () => {
  expect(koreanCity('ATEEZ [인천]', '인천광역시', '')).toBe('Incheon')
  expect(koreanCity('AKMU CONCERT [고양 (앵콜) ]', '경기도', '킨텍스')).toBe('Goyang')
  expect(koreanCity('COUNTDOWN FANTASY', '경기도', '킨텍스')).toBe('Goyang')
  expect(koreanCity('CONCERT [전남광주]', '전남광주통합특별시', '')).toBe('Gwangju')
  expect(koreanCity('YOUNITE [일본 치바현]', '', 'MORINO HALL21')).toBeNull()
})

it('venueName : la salle en anglais quand on la connaît, son nom coréen sinon', () => {
  expect(venueName('올림픽공원 (KSPO DOME(체조경기장))')).toBe('KSPO Dome')
  expect(venueName('올림픽공원 (티켓링크 라이브 아레나 (핸드볼경기장))')).toBe(
    'Ticketlink Live Arena',
  )
  expect(venueName('K-POP STAGE (구. 윤형빈소극장 [홍대] )')).toBe('K-POP STAGE')
  expect(venueName('플렉스라운지 (구. 스테이라운지)')).toBe('플렉스라운지')
})

it('bestTicketUrl : hors de Corée, Melon ne s’ouvre que sur son site mondial', () => {
  const ticketlink = 'http://www.ticketlink.co.kr/product/67399'
  const melon = 'https://ticket.melon.com/performance/index.htm?prodId=214439'
  expect(bestTicketUrl([ticketlink, melon])).toBe(
    'https://tkglobal.melon.com/performance/index.htm?prodId=214439&langCd=EN',
  )
  expect(bestTicketUrl([ticketlink])).toBe('https://www.ticketlink.co.kr/product/67399')
  expect(bestTicketUrl(['https://kream.co.kr/products/1', 'pas une adresse'])).toBeNull()
})

it('à deux, c’est le concert de leur groupe', () => {
  const seventeen = act('Seventeen', ['Jeonghan', 'Joshua', 'Hoshi'])
  const joshua = act('Joshua', ['Joshua'], [], true)
  const acts = [joshua, seventeen, NFLYING]
  expect(groupOfDuo('JEONGHAN X JOSHUA: DREAMING [부산]', acts)).toBe(seventeen)
  expect(groupOfDuo('JOSHUA SOLO CONCERT [부산]', acts)).toBeNull()
  expect(groupOfDuo('JOSHUA x ELLE [부산]', acts)).toBeNull()
})
