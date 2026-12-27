/** Les lieux de KOPIS sont en coréen ; le site écrit les siens en anglais. */

/** Une région absente de cette liste n'est pas en Corée : le concert n'est pas pris. */
const AREAS: [RegExp, string][] = [
  [/^서울/, 'Seoul'],
  [/^부산/, 'Busan'],
  [/^대구/, 'Daegu'],
  [/^인천/, 'Incheon'],
  [/^대전/, 'Daejeon'],
  [/^울산/, 'Ulsan'],
  [/^세종/, 'Sejong'],
  [/광주/, 'Gwangju'],
  [/^경기/, 'Gyeonggi'],
  [/^강원/, 'Gangwon'],
  [/^(?:충북|충청북)/, 'Chungcheongbuk'],
  [/^(?:충남|충청남)/, 'Chungcheongnam'],
  [/^(?:전북|전라북)/, 'Jeollabuk'],
  [/^(?:전남|전라남)/, 'Jeollanam'],
  [/^(?:경북|경상북)/, 'Gyeongsangbuk'],
  [/^(?:경남|경상남)/, 'Gyeongsangnam'],
  [/^제주/, 'Jeju'],
]

/** Hors des grandes villes, le titre ou la salle donnent la ville : « [고양 (앵콜) ] ». */
const CITIES: [RegExp, string][] = [
  [/고양|킨텍스/, 'Goyang'],
  [/수원/, 'Suwon'],
  [/성남/, 'Seongnam'],
  [/용인/, 'Yongin'],
  [/안산/, 'Ansan'],
  [/안양/, 'Anyang'],
  [/부천/, 'Bucheon'],
  [/의정부/, 'Uijeongbu'],
  [/화성/, 'Hwaseong'],
  [/평택/, 'Pyeongtaek'],
  [/김포/, 'Gimpo'],
  [/파주/, 'Paju'],
  [/광명/, 'Gwangmyeong'],
  [/하남/, 'Hanam'],
  [/춘천/, 'Chuncheon'],
  [/원주/, 'Wonju'],
  [/강릉/, 'Gangneung'],
  [/청주/, 'Cheongju'],
  [/천안/, 'Cheonan'],
  [/전주/, 'Jeonju'],
  [/여수/, 'Yeosu'],
  [/순천/, 'Suncheon'],
  [/목포/, 'Mokpo'],
  [/포항/, 'Pohang'],
  [/경주/, 'Gyeongju'],
  [/구미/, 'Gumi'],
  [/안동/, 'Andong'],
  [/창원/, 'Changwon'],
  [/김해/, 'Gimhae'],
  [/진주/, 'Jinju'],
]
const METROPOLISES = new Set(AREAS.slice(0, 7).map(([, city]) => city))

/** `null` : pas en Corée. */
export function koreanCity(title: string, area: string, venue: string): string | null {
  const region = AREAS.find(([re]) => re.test(area.trim()))?.[1]
  if (!region) return null
  if (METROPOLISES.has(region)) return region
  const bracket = /\[([^\]]*)\]\s*$/.exec(title)?.[1] ?? ''
  const cityIn = (text: string) => CITIES.find(([re]) => re.test(text))?.[1]
  return cityIn(bracket) ?? cityIn(venue) ?? region
}

/** Du plus précis au plus large : l'Olympic Park a quatre salles. */
const VENUES: [RegExp, string][] = [
  [/KSPO|체조경기장/i, 'KSPO Dome'],
  [/핸드볼경기장|티켓링크 라이브/, 'Ticketlink Live Arena'],
  [/올림픽홀/, 'Olympic Hall'],
  [/올림픽공원/, 'Olympic Park'],
  [/고척/, 'Gocheok Sky Dome'],
  [/인스파이어/, 'NAVER Arena at INSPIRE'],
  [/KBS스포츠월드|KBS아레나/i, 'KBS Arena'],
  [/원더로크/, 'YES24 Wanderloch Hall'],
  [/예스24 라이브홀/, 'YES24 Live Hall'],
  [/블루스퀘어/, 'Blue Square'],
  [/장충체육관/, 'Jangchung Arena'],
  [/잠실학생체육관/, 'Jamsil Students’ Gymnasium'],
  [/잠실실내체육관/, 'Jamsil Arena'],
  [/화정체육관/, 'Korea University Hwajeong Tiger Dome'],
  [/평화의\s?전당/, 'Kyung Hee University Peace Hall'],
  [/연세대학교 대강당/, 'Yonsei University Auditorium'],
  [/이화여자대학교 대강당/, 'Ewha Womans University Auditorium'],
  [/세종대학교 대양홀/, 'Sejong University Daeyang Hall'],
  [/성신여자대학교/, 'Sungshin Women’s University Woonjung Green Campus'],
  [/명화라이브홀/, 'Myunghwa Live Hall'],
  [/무신사 개러지/, 'Musinsa Garage'],
  [/롤링홀/, 'Rolling Hall'],
  [/상상마당/, 'KT&G Sangsang Madang'],
  [/신한카드 SOL페이|NOL 씨어터 합정/i, 'NOL Theater Hapjeong'],
  [/큐브컨벤션/, 'Cube Convention Center'],
  [/동대문디자인플라자/, 'Dongdaemun Design Plaza'],
  [/벡스코/, 'BEXCO'],
  [/킨텍스/, 'KINTEX'],
  [/엑스코/, 'EXCO'],
  [/코엑스/, 'COEX'],
  [/고양종합운동장/, 'Goyang Stadium'],
  [/서울월드컵경기장/, 'Seoul World Cup Stadium'],
]

/** Une salle inconnue garde son nom coréen, sans ses anciens noms : le plan la trouve. */
export function venueName(raw: string): string | null {
  const known = VENUES.find(([re]) => re.test(raw))?.[1]
  if (known) return known
  const latin = /^[\x20-\x7e]{4,}?(?=\s*[([]|$)/.exec(raw)?.[0]
  return (latin ?? raw.replace(/\s*[([].*$/, '')).trim() || null
}

/** Les billetteries, celle qui sert le mieux un étranger d'abord. */
const SHOPS = [
  'ticket.melon.com',
  'ticket.interpark.com',
  'nol.yanolja.com',
  'ticket.yes24.com',
  'www.ticketlink.co.kr',
  'booking.naver.com',
]

export function bestTicketUrl(urls: readonly string[]): string | null {
  const [best] = urls
    .filter((url) => URL.canParse(url))
    .map((url) => new URL(url))
    .filter(({ host }) => SHOPS.includes(host))
    .sort((a, b) => SHOPS.indexOf(a.host) - SHOPS.indexOf(b.host))
  if (!best) return null
  best.protocol = 'https:'
  // Hors de Corée, le site coréen de Melon rend une page vide (HTTP 423). Le site
  // mondial vend les mêmes concerts, sous le même numéro.
  if (best.host === 'ticket.melon.com') {
    best.host = 'tkglobal.melon.com'
    best.searchParams.set('langCd', 'EN')
  }
  return best.href
}
