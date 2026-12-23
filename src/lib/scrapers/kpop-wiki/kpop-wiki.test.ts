import { describe, expect, it } from 'vitest'
import { announcementYears } from './client'
import { parseTourStops, tourName } from './concerts'
import { parseRelease } from './releases'
import { infoboxField, parseWikiTables, stripMarkup } from './wikitext'

// Extraits RÉELS de kpop.fandom.com, relevés le 2026-12-23.
const IU_TOUR = {
  title: "2027 IU World Tour Concert 'A Known Person'",
  wikitext: `{{Infobox concert
| name         = 2027 IU World Tour Concert <A Known Person>
| image        = <gallery>
IU 2027 World Tour poster.png|Main
</gallery>
| artist       = [[IU]]
| associated   = ''[[Unknown Person]]''
| start_date   = January 16, 2027
}}
==Dates==
{| class="wikitable" style="text-align:center;"
|-
!Date
!City
!Country
!Venue
|-
! colspan="4" |Asia
|-
|January 16, 2027
| rowspan="2" |Bangkok
| rowspan="2" |Thailand
| rowspan="2" |Rajamangala National Stadium
|-
|January 17, 2027
|-
|January 30, 2027
| rowspan="2" |Bulacan
| rowspan="2" |Phillippines
| rowspan="2" |Phillippine Sports Stadium
|-
|January 31, 2027
|-
! colspan="4" |Oceania
|-
|February 27, 2027
|Sydney
|Australia
|Engie Staduim
|-
|March 6, 2027
| rowspan="2" colspan="2" |Singapore
| rowspan="2" colspan="2" |National Stadium
|-
|March 7, 2027
|}`,
}

// Pays écrit UNE fois pour six soirs et trois villes (rowspan imbriqués).
const NEXZ_TOUR = {
  title: "NEXZ 1st Asia Tour 'Saucin' the World'",
  wikitext: `{{Infobox_concert|artist=[[NEXZ]]|associated=[[I Spy]]|legs=1}}
== Dates ==
{| class="wikitable" style="text-align:center;"
|-
! '''Date'''
! '''City'''
! '''Country'''
! '''Venue'''
|-
| January 16, 2027
| rowspan="2" | Hyogo
| rowspan="4" | Japan
| rowspan="2" | Kobe World Hall
|-
| January 17, 2027
|-
| January 23, 2027
| rowspan="2" | Aichi
| rowspan="2" | {{WP|en|Port Messe Nagoya}}<ref>[https://x.com/a Post]</ref>
|-
| January 24, 2027
|-
| February 14, 2027
| colspan="2" | Hong Kong
| TBA
|-
| March 1, 2027
| TBA
| Japan
| –
|}`,
}

describe('parseTourStops', () => {
  it('regroupe les soirs consécutifs et corrige le nom du pays', () => {
    expect(
      parseTourStops(IU_TOUR).map((s) => [s.firstDay, s.lastDay, s.city, s.country, s.venue]),
    ).toEqual([
      ['2027-01-16', '2027-01-17', 'Bangkok', 'Thailand', 'Rajamangala National Stadium'],
      ['2027-01-30', '2027-01-31', 'Bulacan', 'Philippines', 'Phillippine Sports Stadium'],
      ['2027-02-27', '2027-02-27', 'Sydney', 'Australia', 'Engie Staduim'],
      ['2027-03-06', '2027-03-07', 'Singapore', 'Singapore', 'National Stadium'],
    ])
  })

  it('déplie les rowspan imbriqués, vide « TBA » et saute une ville inconnue', () => {
    const stops = parseTourStops(NEXZ_TOUR)
    expect(stops.map((s) => [s.city, s.country, s.venue])).toEqual([
      ['Hyogo', 'Japan', 'Kobe World Hall'],
      ['Aichi', 'Japan', 'Port Messe Nagoya'],
      ['Hong Kong', 'Hong Kong', null],
    ])
    expect(stops[0]).toMatchObject({ artists: ['NEXZ'], tour: "Saucin' the World" })
  })

  it('une clé par étape, stable et unique', () => {
    const urls = parseTourStops(IU_TOUR).map((s) => s.sourceUrl)
    expect(urls[0]).toMatch(/^https:\/\/kpop\.fandom\.com\/wiki\/.+#2027-01-16_bangkok$/)
    expect(new Set(urls).size).toBe(urls.length)
  })

  it('une page sans artiste ou sans tableau de dates ne rend rien', () => {
    expect(parseTourStops({ title: 'X', wikitext: '==Dates==\nTBA' })).toEqual([])
    expect(parseTourStops({ ...IU_TOUR, wikitext: IU_TOUR.wikitext.split('==Dates')[0] })).toEqual(
      [],
    )
  })
})

describe('tourName', () => {
  it.each([
    ["ATEEZ 2027 World Tour 'Zero to All'", 'Zero to All'],
    ['2026 VERIVERY Concert "Give Me Five, Keep That Vibe"', 'Give Me Five, Keep That Vibe'],
    ['XG World Tour: The Core', 'The Core'],
    ['2026–27 aespa Live Tour - SYNK : Complæxity -', 'SYNK : Complæxity'],
    ['Art of Blue Blood', 'Art of Blue Blood'],
  ])('%s → %s', (title, expected) => {
    expect(tourName(title)).toBe(expected)
  })
})

describe('parseRelease', () => {
  const page = (title: string, fields: string) => ({
    title,
    wikitext: `{{Infobox album\n${fields}\n}}`,
  })

  it('lit artiste, titre et date, à minuit KST', () => {
    const [r] = parseRelease(
      page(
        'Unknown Person',
        '| name = Unknown Person\n| artist = [[IU]]\n| released = January 4, 2027',
      ),
    )
    expect(r).toMatchObject({
      artist: 'IU',
      title: 'Unknown Person',
      startAt: '2027-01-03T15:00:00.000Z',
      status: 'tentative',
      sourceUrl: 'https://kpop.fandom.com/wiki/Unknown_Person',
    })
  })

  it('retire les chevrons de style et la parenthèse de désambiguïsation', () => {
    expect(
      parseRelease(
        page(
          "'Love&Pop' Pt.3",
          '| name = <Love&Pop> Pt.3\n| artist = [[tripleS]]\n| released = January 27, 2027',
        ),
      )[0].title,
    ).toBe('Love&Pop Pt.3')
    expect(
      parseRelease(
        page(
          'Telepathy (AEN)',
          '| artist = [[AEN]]\n| released = January 13, 2027 {{small|(digital)}}',
        ),
      )[0].title,
    ).toBe('Telepathy')
  })

  it('une collaboration donne une entrée par artiste', () => {
    expect(
      parseRelease(page('X', '| artist = [[A (singer)|A]] & [[B]]\n| released = May 1, 2027')).map(
        (r) => r.artist,
      ),
    ).toEqual(['A (singer)', 'B'])
  })

  it('une date floue n’entre jamais au calendrier', () => {
    expect(parseRelease(page('X', '| artist = [[RIIZE]]\n| released = 2027'))).toEqual([])
    expect(parseRelease(page('X', '| artist = [[A]]\n| released = January 2027'))).toEqual([])
  })
})

describe('wikitext', () => {
  it('infoboxField ne coupe pas sur le « | » d’un lien', () => {
    expect(infoboxField('| artist = [[Nayeon (TWICE)|Nayeon]]\n| x = 1', 'artist')).toBe(
      '[[Nayeon (TWICE)|Nayeon]]',
    )
  })
  it('stripMarkup garde le texte, retire références et modèles', () => {
    expect(stripMarkup("'''KSPO''' Dome<ref>x</ref> {{small|(2)}}")).toBe('KSPO Dome')
  })
  it('un tableau vide ne casse rien', () => {
    expect(parseWikiTables('{| class="wikitable"\n|}')).toEqual([])
  })
})

describe('announcementYears', () => {
  it('lit aussi l’année suivante à partir de septembre', () => {
    expect(announcementYears(new Date('2026-08-31T00:00:00Z'))).toEqual([2026])
    expect(announcementYears(new Date('2026-09-01T00:00:00Z'))).toEqual([2026, 2027])
  })
})
