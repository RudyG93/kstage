import { describe, expect, it } from 'vitest'
import type { WikiArtist } from './disc-pages'
import { pageOf } from './release-match'
import { parseReleasePage, type ReleasePage } from './release-page'

// De vraies pages, relevées le 2026-12-29 et raccourcies.
const PERFECT_STORM = `{{Infobox album
| name     = Perfect Storm
| type     = Mini
| artist   = [[TXT]]
| released = November 16, 2026
}}
'''''Perfect Storm''''' is the ninth mini album by [[TXT]]. It was released on November 16, 2026 with "Angel Bite" serving as the album's title track.<ref>[https://x.com/a "Not a track" serving as a title track]</ref>

==Track list==
#"Storm Is... (지금까지와는 다른 무언가가 필요해)" - 3:16
#"Angel Bite" - 2:33
#"[[Switchblade]]" (feat. {{WP|en|Ty Dolla $ign}}) - 3:02
#"Pop (Holiday Ver.) - 2:14
#* "Voice Memo" - 0:57
;International
#"Angel Bite (English Ver.)" - 2:33
<!--
#"Secret" - 1:00
-->

==Video links==
* [https://www.youtube.com/watch?v=M9G4guYg-i8 "Angel Bite" music video]
** [https://www.youtube.com/watch?v=JCCE6Mds2C8 MV teaser #1] / [https://www.youtube.com/watch?v=0kKD3b2nwfQ #2]
* Concept films: [https://www.youtube.com/watch?v=HQdQRzYJvmc Day] / [https://youtu.be/dw_3LaYZs88 Dusk]
* [https://weverse.io/x Weverse]

{{TXT}}`
const read = (wikitext: string, title = 'Perfect Storm') => parseReleasePage({ title, wikitext })!

describe('une page de sortie', () => {
  const page = read(PERFECT_STORM)

  it('donne le premier disque de la liste, durées et invités compris', () => {
    expect(page.tracks).toEqual([
      {
        title: 'Storm Is...',
        original: '지금까지와는 다른 무언가가 필요해',
        credit: null,
        seconds: 196,
      },
      { title: 'Angel Bite', original: null, credit: null, seconds: 153 },
      { title: 'Switchblade', original: null, credit: 'feat. Ty Dolla $ign', seconds: 182 },
      // Il manque un guillemet sur la page.
      { title: 'Pop (Holiday Ver.)', original: null, credit: null, seconds: 134 },
    ])
  })

  it('reconnaît le morceau principal, et le format', () => {
    expect(page.titleTracks).toEqual(['Angel Bite'])
    expect([page.kind, page.day]).toEqual(['ep', '2026-11-16'])
  })

  it('sépare un nom coréen qui contient lui-même des parenthèses', () => {
    const [track] = read(
      PERFECT_STORM.replace('"Angel Bite" - 2:33', '"MiiWAN (美完소년 (미완소년))" - 2:33').replace(
        /#"Storm Is.*\n/,
        '',
      ),
    ).tracks
    expect([track.title, track.original]).toEqual(['MiiWAN', '美完소년 (미완소년)'])
  })

  it('nomme chaque vidéo comme le wiki', () => {
    expect(page.videos).toEqual([
      { id: 'M9G4guYg-i8', label: '"Angel Bite" music video' },
      { id: 'JCCE6Mds2C8', label: 'MV teaser #1' },
      { id: '0kKD3b2nwfQ', label: 'MV teaser #2' },
      { id: 'HQdQRzYJvmc', label: 'Concept films: Day' },
      { id: 'dw_3LaYZs88', label: 'Concept films: Dusk' },
    ])
  })

  it('avant la sortie, lit une liste incomplète à puces, et deux morceaux principaux', () => {
    const early = read(
      PERFECT_STORM.replace(/==Track list==[\s\S]*/, '==Confirmed tracks==\n* "Click" - 2:39\n'),
    )
    expect(early.tracks.map((track) => track.title)).toEqual(['Click'])
    const two = read(PERFECT_STORM.replace('with "Angel Bite"', 'with "Good Day" and "Haerise"'))
    expect(two.titleTracks).toEqual(['Good Day', 'Haerise'])
  })

  it('écarte une chanson de l’album : ce n’est pas une sortie', () => {
    const song = PERFECT_STORM.replace('Infobox album', 'Infobox song')
    expect(parseReleasePage({ title: 'Angel Bite', wikitext: song })).toBeNull()
  })

  it('reconnaît une déclinaison, à son titre ou à sa fiche', () => {
    const typed = (type: string) => read(PERFECT_STORM.replace('= Mini', `= ${type}`)).isVariant
    expect(['Mini', 'Best', 'Special', 'Remix', 'OST', 'Live'].map(typed)).toEqual([
      false,
      false,
      false,
      true,
      true,
      true,
    ])
    const remix = PERFECT_STORM.replace('= Perfect Storm', '= Perfect Storm (Zedd Remix)')
    expect(read(remix).isVariant).toBe(true)
  })

  it('écarte une page sans jour précis', () => {
    expect(
      parseReleasePage({
        title: 'X',
        wikitext: PERFECT_STORM.replace('November 16, 2026', 'November 2026'),
      }),
    ).toBeNull()
  })
})

describe('la page d’une de nos sorties', () => {
  const artist = (over: Partial<WikiArtist> = {}): WikiArtist => ({
    id: 'g',
    names: ['TXT'],
    wikiPage: null,
    homes: [],
    members: [],
    albumIds: new Set(),
    ...over,
  })
  const release = (title: string, day = '2026-11-16') => ({
    id: 'e',
    title,
    start_at: `${day}T09:00:00Z`,
    source_url: 'https://kpopofficial.com/album/x/',
    apple_music_id: null,
    apple_music_world_id: null,
  })
  const page = (over: Partial<ReleasePage>): ReleasePage => ({
    ...read(PERFECT_STORM),
    page: over.name ?? 'Perfect Storm',
    ...over,
  })

  it('se retrouve par son nom, à trois jours près', () => {
    const pages = [page({ name: 'Other' }), page({}), page({ name: 'Third' })]
    const title = 'TXT 9th Mini Album – PERFECT STORM (2026)'
    expect(pageOf(release(title, '2026-11-18'), artist(), pages)?.name).toBe('Perfect Storm')
    expect(pageOf(release(title, '2026-11-25'), artist(), pages)).toBeNull()
  })

  it('ne prend jamais celle d’un autre artiste', () => {
    const pages = [page({ artists: ['ATEEZ'] })]
    expect(pageOf(release('TXT – PERFECT STORM'), artist(), pages)).toBeNull()
  })

  it('retrouve un solo rangé sous le groupe', () => {
    const pages = [page({ name: 'Gleam Hour', artists: ['Wendy (Red Velvet)'] })]
    const wendy = release('WENDY 4th Mini Album – Gleam Hour (2026)')
    expect(pageOf(wendy, artist({ names: ['Red Velvet'] }), pages)?.name).toBe('Gleam Hour')
  })

  it('sous un autre nom, se contente de la seule sortie de ce jour-là', () => {
    const coward = page({ name: 'Coward', artists: ['PENTAGON'], kind: 'single' })
    const pentagon = artist({ names: ['PENTAGON'] })
    const single = release('PENTAGON 10th Anniversary Single – 겁쟁이 (2026)')
    expect(pageOf(single, pentagon, [coward])?.name).toBe('Coward')
    expect(pageOf(single, pentagon, [coward, { ...coward, name: 'Else' }])).toBeNull()
    // L'album, plutôt que son single promotionnel du même jour.
    expect(pageOf(single, pentagon, [coward, page({ artists: ['PENTAGON'] })])?.name).toBe(
      'Perfect Storm',
    )
  })
})
