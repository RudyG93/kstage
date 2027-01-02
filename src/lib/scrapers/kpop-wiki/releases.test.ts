import { describe, expect, it } from 'vitest'
import type { WikiArtist } from './disc-pages'
import { pageOf } from './release-match'
import { parseReleasePage, type ReleasePage } from './release-page'
import { newReleases } from './releases'

const artist = (name: string, over: Partial<WikiArtist> = {}): WikiArtist => ({
  id: name,
  names: [name],
  wikiPage: null,
  homes: [],
  members: [],
  albumIds: new Set(),
  ...over,
})
const member = (name: string, wikiPage: string | null = null) => ({ name, wikiPage })
const ARTISTS = [
  artist('ITZY'),
  artist('Stray Kids', {
    members: [member('Hyunjin'), member('Lee Know'), member('Felix', 'Felix')],
  }),
  artist('Lee Know', { homes: ['Stray Kids'] }),
  artist('Seventeen', {
    names: ['Seventeen', 'SEVENTEEN'],
    members: [member('Jeonghan'), member('Joshua')],
  }),
  artist('Triple iz', { members: [member('E.Ji', 'E.Ji (Triple iz)')] }),
  artist('A.C.E', { wikiPage: 'A.C.E (boy group)' }),
  artist('PLAVE'),
  artist('RIIZE'),
  artist('EXO'),
  artist('EXO-KASE', { wikiPage: 'EXO-KASE', unitOf: 'EXO' }),
  artist('tripleS'),
  artist('Moon', { wikiPage: 'Moon (sub-unit)', unitOf: 'tripleS' }),
]
/** Une page du wiki, telle qu'elle est écrite. */
const page = (name: string, credit: string, day: string, box = 'single'): ReleasePage =>
  parseReleasePage({
    title: name,
    wikitext: `{{Infobox ${box}\n| name = ${name}\n| artist = ${credit}\n| released = ${day}\n}}`,
  })!
const release = (group_id: string, title: string, day: string) => ({
  id: title,
  group_id,
  title,
  start_at: `${day}T09:00:00Z`,
  source_url: null,
  apple_music_id: null,
  apple_music_world_id: null,
})
const missing = (pages: ReleasePage[], ours: ReturnType<typeof release>[] = []) => {
  const artistOf = new Map(ARTISTS.map((one) => [one.id, one]))
  const matched = ours.map((one) => ({
    release: one,
    page: pageOf(one, artistOf.get(one.group_id)!, pages),
  }))
  return newReleases(
    pages,
    ARTISTS,
    Map.groupBy(matched, ({ release }) => release.group_id),
  ).map(({ artist: { id }, title }) => `${id} : ${title}`)
}

describe('les sorties que le calendrier n’a pas', () => {
  // « ALL IN » et « On My Way » n'étaient jamais entrés : leur page est née après leur sortie.
  it('en fait partie une sortie que personne n’avait annoncée', () => {
    expect(missing([page('ALL IN', '[[ITZY]]', 'December 22, 2026', 'album')])).toEqual([
      'ITZY : ALL IN',
    ])
  })

  it('pas celle qu’on a, même datée autrement', () => {
    const pages = [page('Tunnel Vision', '[[ITZY]]', 'November 10, 2026', 'album')]
    const ours = [release('ITZY', 'ITZY 11th Mini Album – TUNNEL VISION (2026)', '2026-11-09')]
    expect(missing(pages, ours)).toEqual([])
  })

  it('dans le doute, rien : une des nôtres, ce jour-là, n’a pas trouvé sa page', () => {
    const pages = [
      page('겁쟁이', '[[ITZY]]', 'October 10, 2026'),
      page('Coward', '[[ITZY]]', 'October 10, 2026'),
    ]
    expect(missing(pages, [release('ITZY', 'Mysterious', '2026-10-09')])).toEqual([])
  })

  it('deux sorties à deux jours d’écart sont deux sorties', () => {
    const pages = [
      page('First', '[[ITZY]]', 'March 25, 2026'),
      page('Second', '[[ITZY]]', 'March 27, 2026'),
    ]
    expect(missing(pages, [release('ITZY', 'First', '2026-03-25')])).toEqual(['ITZY : Second'])
  })

  it('pas un remix, ni une version anglaise', () => {
    const pages = [
      page('ALL IN (Zedd Remix)', '[[ITZY]]', 'January 2, 2027'),
      page('ALL IN (English Ver.)', '[[ITZY]]', 'January 2, 2027'),
    ]
    expect(missing(pages)).toEqual([])
  })
})

describe('à qui elle va', () => {
  const ownersOf = (credit: string) => missing([page('Dang', credit, 'December 21, 2026')])

  it('un membre qui a sa page : chez lui', () => {
    expect(ownersOf('[[Lee Know (Stray Kids)|Lee Know]]')).toEqual(['Lee Know : Dang'])
  })
  it('un membre sans page : chez son groupe, sous son nom', () => {
    expect(ownersOf('[[Hyunjin (Stray Kids)|Hyunjin]]')).toEqual(['Stray Kids : Hyunjin – Dang'])
    expect(ownersOf('[[Jeonghan X Joshua]]')).toEqual(['Seventeen : Jeonghan X Joshua – Dang'])
  })
  it('sans parenthèse, la page que cite son groupe, pas un homonyme', () => {
    expect(ownersOf('[[Felix]]')).toEqual(['Stray Kids : Felix – Dang'])
    expect(ownersOf('[[E.Ji]]')).toEqual([])
    const duo = '[[Hyunjin (Stray Kids)|Hyunjin]] & [[E.Ji (Triple iz)|E.Ji]]'
    expect(ownersOf(duo)).toEqual(['Stray Kids : Hyunjin – Dang', 'Triple iz : E.Ji – Dang'])
  })
  it('une sous-unité : chez son groupe, sous son nom, et à sa page seulement', () => {
    const credits = ['[[EXO-KASE]]', '[[Moon (sub-unit)|Moon]]', '[[Moon]]']
    expect(
      missing(credits.map((credit, i) => page(`Disque ${i}`, credit, 'December 1, 2026'))),
    ).toEqual(['EXO : EXO-KASE – Disque 0', 'tripleS : Moon – Disque 1'])
  })
  it('un ancien membre : nulle part', () => {
    expect(ownersOf('[[Woojin (Stray Kids)|Woojin]]')).toEqual([])
  })
  it('un homonyme : nulle part', () => {
    expect(ownersOf('[[Ace (VAV)|Ace]]')).toEqual([])
  })
  it('une chanson à deux : chez les deux', () => {
    expect(ownersOf('[[PLAVE]] & [[RIIZE]]')).toEqual(['PLAVE : Dang', 'RIIZE : Dang'])
    const duo = '[[Lee Know (Stray Kids)|Lee Know]] & [[Jeonghan (SEVENTEEN)|Jeonghan]]'
    expect(ownersOf(duo)).toEqual(['Lee Know : Dang', 'Seventeen : Jeonghan – Dang'])
  })
})
