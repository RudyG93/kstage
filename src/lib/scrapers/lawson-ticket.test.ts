import { describe, expect, it } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { linkJapanTickets, parseListings, ticketCode } from './lawson-ticket'

// Vraies fiches de l-tike.com, relevées le 2026-12-25 et raccourcies.
const box = (category: string, artist: string, code: string, days: string) =>
  `<div class="ResultBox boxContents prfSummaryItem" data-currentdataflg="0">
     <span class="ResultBox__type"> <span class="category" id="gr">${category}</span> </span>
     <h3 class="ResultBox__title">${artist}</h3>
     <a href="javascript:void(0)" class="Button -small entryBtn" data-lcode="${code}"
        data-rcptypename="02" data-prfname="${artist}" data-prfdate="${days}"
        data-basevenuename="札幌文化芸術劇場ｈｉｔａｒｕ"> 詳細はこちら </a>
   </div>`
const PAGE = [
  box('コンサート', '＆ＴＥＡＭ', '11227', '20261226'),
  box('コンサート', 'ＥＮＨＹＰＥＮ', '84231', '20270206,20270207'),
  box('映画', 'ＥＮＨＹＰＥＮ', '90207', '20270207'),
  box('コンサート', 'ＹＯＵＮＧＨＯＯＮ', '72605', '20270106'),
].join('\n')

// Rangé à minuit à Séoul, comme en base.
const concert = (first: string, last: string, names: string[]) => ({
  start_at: new Date(Date.parse(`${first}T00:00:00+09:00`)).toISOString(),
  end_at: new Date(Date.parse(`${last}T00:00:00+09:00`)).toISOString(),
  names,
})

describe('parseListings', () => {
  it('lit les concerts, pas leurs retransmissions au cinéma', () => {
    const listings = parseListings(PAGE)
    expect(listings.map(({ code }) => code)).toEqual(['11227', '84231', '72605'])
    expect(listings[1].days).toEqual(['2027-02-06', '2027-02-07'])
  })
})

describe('ticketCode', () => {
  const listings = parseListings(PAGE)

  it('reconnaît l’artiste et l’un de ses jours', () => {
    expect(ticketCode(concert('2026-12-26', '2026-12-27', ['&TEAM']), listings)).toBe('11227')
    expect(ticketCode(concert('2027-02-07', '2027-02-07', ['ENHYPEN']), listings)).toBe('84231')
  })

  it('refuse un autre jour, et un nom qui commence pareil', () => {
    expect(ticketCode(concert('2027-02-19', '2027-02-20', ['ENHYPEN']), listings)).toBeNull()
    expect(ticketCode(concert('2027-01-06', '2027-01-06', ['Young K']), listings)).toBeNull()
  })
})

describe('linkJapanTickets', () => {
  const now = Date.parse('2026-12-25T09:00:00Z')
  const row = (id: string, name: string, first: string, last: string, more = {}) => ({
    id,
    ...concert(first, last, []),
    title: id,
    type: 'concert',
    country: 'Japan',
    hidden: false,
    ticket_url: null as string | null,
    groups: { name, name_aliases: name === 'TXT' ? ['연준', 'TOMORROW X TOGETHER'] : [] },
    ...more,
  })

  it('relie ce qui est en vente, laisse le reste en attente', async () => {
    const events = [
      row('Fukuoka', 'ENHYPEN', '2027-02-06', '2027-02-07'),
      row('Saitama', 'BABYMONSTER', '2027-04-24', '2027-04-24'),
      row('Paris', 'ENHYPEN', '2027-02-06', '2027-02-07', { country: 'France' }),
    ]
    const search = async () => parseListings(PAGE)
    const result = await linkJapanTickets(fakeDb({ events }), { search, pauseMs: 0, now })
    expect(result).toEqual({
      artists: 2,
      found: ['ENHYPEN : Fukuoka'],
      waiting: ['BABYMONSTER : Saitama'],
      error: null,
    })
    expect(events.map((e) => e.ticket_url)).toEqual([
      'https://l-tike.com/search/?lcd=84231',
      null,
      null,
    ])
  })

  it('cherche aussi l’autre nom latin : TXT se vend sous TOMORROW X TOGETHER', async () => {
    const asked: string[] = []
    const search = async (keyword: string) => {
      asked.push(keyword)
      return parseListings(box('コンサート', keyword, '71447', '20270107,20270108'))
    }
    const events = [row('Tokyo', 'TXT', '2027-01-07', '2027-01-08')]
    await linkJapanTickets(fakeDb({ events }), { search, pauseMs: 0, now })
    expect(asked).toEqual(['TXT', 'TOMORROW X TOGETHER'])
  })

  it('site trop lent : garde ce qui est trouvé, et s’arrête avant d’être coupé', async () => {
    const events = [
      row('Fukuoka', 'ENHYPEN', '2027-02-06', '2027-02-07'),
      row('Saitama', 'BABYMONSTER', '2027-04-24', '2027-04-24'),
    ]
    const search = async () => {
      await new Promise((resolve) => setTimeout(resolve, 30))
      return parseListings(PAGE)
    }
    const result = await linkJapanTickets(fakeDb({ events }), {
      search,
      pauseMs: 0,
      budgetMs: 10,
      now,
    })
    expect(result).toMatchObject({ artists: 1, found: ['ENHYPEN : Fukuoka'] })
    expect(result.error).toMatch(/trop lent/)
  })
})
