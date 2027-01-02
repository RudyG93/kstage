import { describe, expect, it } from 'vitest'
import { mergeDiscs, type AppleAlbum, type ListedDisc } from './merge'

const album = (
  album_id: number,
  title: string,
  released_on: string,
  stores: string[],
  kind = 'album',
): AppleAlbum => ({ album_id, title, released_on, stores, kind })
const listed = (
  title: string,
  released_on: string,
  over: Partial<ListedDisc> = {},
): ListedDisc => ({
  title,
  kind: 'album',
  released_on,
  spotify_id: `spotify-${title}`,
  apple_music_id: null,
  ...over,
})
const urls = (discs: ReturnType<typeof mergeDiscs>) => discs.map((d) => d.apple?.url)

// EXO, « BIRD -THE BEST ver.- » : MusicBrainz donnait 1681529652, mort partout le
// 27/12/2026. Rudy tombait sur une page qui n'existe plus.
describe('le lien Apple Music', () => {
  const JAPAN = album(100, 'KESHIKI', '2025-03-01', ['jp'])
  const WORLD = album(200, 'KESHIKI', '2025-03-01', ['us', 'kr'])

  it('ouvre le numéro de la boutique du visiteur', () => {
    const inCountry = (country: string | null) => urls(mergeDiscs([JAPAN, WORLD], [], country))
    expect(inCountry('JP')).toEqual(['https://music.apple.com/jp/album/100'])
    expect(inCountry('KR')).toEqual(['https://music.apple.com/kr/album/200'])
    expect(inCountry('FR')).toEqual(['https://geo.music.apple.com/album/200'])
    expect(inCountry(null)).toEqual(['https://geo.music.apple.com/album/200'])
  })

  it('absent de sa boutique : une où le disque existe vraiment', () => {
    expect(urls(mergeDiscs([WORLD], [], 'JP'))).toEqual(['https://music.apple.com/us/album/200'])
    expect(urls(mergeDiscs([JAPAN], [], 'FR'))).toEqual(['https://music.apple.com/jp/album/100'])
  })

  it('ne reprend jamais le numéro de MusicBrainz', () => {
    const [disc] = mergeDiscs(
      [],
      [listed('BIRD', '2023-04-15', { apple_music_id: 1681529652 })],
      'JP',
    )
    expect(disc.apple).toBeNull()
  })
})

describe('la page Spotify', () => {
  const EXO = [
    album(1488308374, 'OBSESSION', '2019-11-27', ['us', 'jp', 'kr']),
    album(1446231540, 'LOVE SHOT', '2018-12-13', ['us', 'jp', 'kr'], 'ep'),
  ]
  const spotifyOf = (...discs: ListedDisc[]) =>
    Object.fromEntries(mergeDiscs(EXO, discs, 'JP').map((d) => [d.title, d.spotifyId]))

  it('se retrouve par le numéro Apple, le titre, ou le jour', () => {
    expect(spotifyOf(listed('러브샷', '2018-01-01', { apple_music_id: 1446231540 }))).toMatchObject(
      { 'LOVE SHOT': 'spotify-러브샷' },
    )
    expect(spotifyOf(listed('Obsession', '2019-11-28'))).toMatchObject({
      OBSESSION: 'spotify-Obsession',
    })
    expect(spotifyOf(listed('옵세션', '2019-11-27'))).toMatchObject({ OBSESSION: 'spotify-옵세션' })
  })

  it('un gros album inconnu de MusicBrainz est là quand même, et s’écoute chez Apple', () => {
    const [obsession] = mergeDiscs(EXO, [], 'JP')
    expect(obsession).toMatchObject({ title: 'OBSESSION', spotifyId: null })
    expect(obsession.apple?.embedUrl).toBe(
      'https://embed.music.apple.com/jp/album/1488308374?theme=auto',
    )
  })

  it('un autre single du même jour n’est pas le même disque sous un autre nom', () => {
    const [enemy] = mergeDiscs(
      [album(1, 'ENEMY', '2025-07-30', ['jp'], 'single')],
      [listed('superstars', '2025-07-31', { kind: 'single' })],
      'JP',
    )
    expect(enemy.spotifyId).toBeNull()
  })

  // MusicBrainz range une réédition avec l'original : numéro Apple et jour de l'une,
  // page Spotify de l'autre. « THE POWER OF MUSIC » ouvrait « THE WAR ».
  it('entre l’original et sa réédition, le titre décide', () => {
    const discs = mergeDiscs(
      [
        album(1263043441, 'THE WAR', '2017-07-18', ['jp']),
        album(1279099104, 'THE POWER OF MUSIC', '2017-09-05', ['jp'], 'ep'),
      ],
      [listed('THE WAR', '2017-09-05', { apple_music_id: 1279099104 })],
      'JP',
    )
    expect(discs.map((d) => [d.title, d.spotifyId])).toEqual([
      ['THE POWER OF MUSIC', null],
      ['THE WAR', 'spotify-THE WAR'],
    ])
  })

  it('seul un artiste absent d’Apple Music garde la liste de MusicBrainz', () => {
    const guest = listed('GANADARA', '2022-03-11', { kind: 'single' })
    expect(mergeDiscs(EXO, [guest], 'JP').map((d) => d.title)).toEqual(['OBSESSION', 'LOVE SHOT'])
    expect(mergeDiscs([], [guest], 'JP').map((d) => d.title)).toEqual(['GANADARA'])
  })
})

// Vrais cas, relevés sur les 3 212 disques de 220 artistes le 27/12/2026.
describe('un disque, une ligne', () => {
  const shown = (...albums: AppleAlbum[]) => mergeDiscs(albums, [], 'JP').map((d) => d.title)

  it('sous son nom coréen et son nom anglais', () => {
    const dingga = [
      album(1, '딩가딩가', '2020-10-20', ['us', 'jp', 'id'], 'single'),
      album(2, 'Dingga', '2020-10-20', ['us', 'id'], 'single'),
    ]
    expect(shown(...dingga)).toEqual(['Dingga'])
    // Le numéro japonais du premier sert toujours.
    expect(urls(mergeDiscs(dingga, [], 'JP'))).toEqual(['https://music.apple.com/jp/album/1'])
  })

  it('sous un nom par boutique', () => {
    expect(
      shown(
        album(1, 'LOVE YOURSELF Ten ‘Tear’', '2018-05-18', ['jp']),
        album(2, 'Love Yourself 轉 ‘Tear’', '2018-05-18', ['us', 'id']),
      ),
    ).toEqual(['Love Yourself 轉 ‘Tear’'])
  })

  it('avec un invité, ou une mention en plus', () => {
    expect(
      shown(
        album(1, 'Dirty Work', '2025-06-27', ['us'], 'single'),
        album(2, 'Dirty Work (feat. Flo Milli)', '2025-06-27', ['us'], 'single'),
        album(3, 'HOP', '2024-12-13', ['us', 'kr']),
        album(4, '合 (HOP)', '2024-12-13', ['jp']),
      ),
    ).toEqual(['Dirty Work', 'HOP'])
  })

  it('ressorti des années plus tard : sa première date', () => {
    expect(
      mergeDiscs(
        [
          album(1, 'Red Moon', '2022-06-01', ['jp'], 'ep'),
          album(2, 'Red Moon', '2018-07-16', ['us'], 'ep'),
        ],
        [],
        'JP',
      ).map((d) => [d.released_on, d.apple?.url]),
    ).toEqual([['2018-07-16', 'https://music.apple.com/jp/album/1']])
  })

  it('mais deux disques du même jour restent deux disques', () => {
    expect(
      shown(
        album(1, 'Falling Up', '2024-10-07', ['us', 'jp'], 'single'),
        album(2, 'NIGHT', '2024-10-07', ['us', 'jp'], 'single'),
        album(3, 'DREAMSCAPE', '2024-11-11', ['us']),
        album(4, 'DREAM( )SCAPE', '2024-03-25', ['us'], 'ep'),
        album(5, 'FREEDOM', '2013-05-25', ['jp']),
        album(6, 'オレンジ色の空', '2013-05-25', ['jp']),
      ),
    ).toEqual(['DREAMSCAPE', 'Falling Up', 'NIGHT', 'DREAM( )SCAPE', 'FREEDOM', 'オレンジ色の空'])
  })
})

it('le single du même nom que l’album n’est pas un deuxième disque', () => {
  const discs = mergeDiscs(
    [
      album(1, 'Looks Can Kill', '2026-10-20', ['us'], 'ep'),
      album(2, 'Looks Can Kill', '2026-10-05', ['us'], 'single'),
      album(3, 'Renegade', '2026-12-02', ['us'], 'single'),
    ],
    [],
    null,
  )
  expect(discs.map((d) => [d.title, d.kind])).toEqual([
    ['Renegade', 'single'],
    ['Looks Can Kill', 'ep'],
  ])
})

// Relevé en base le 2026-12-28 : « AD MARE » de NMIXX, sorti chez Apple en single et en EP, sa
// page Spotify notée sur le single. Le single écarté, la page partait avec lui.
describe('la page Spotify', () => {
  const pages = (...args: Parameters<typeof mergeDiscs>) =>
    mergeDiscs(...args).map(({ title, spotifyId }) => [title, spotifyId])

  it('d’un single passe à l’EP du même nom, sorti le même jour', () => {
    const albums = [
      album(1, 'AD MARE', '2022-02-22', ['us'], 'ep'),
      album(2, 'AD MARE', '2022-02-22', ['us'], 'single'),
    ]
    const mare = listed('AD MARE', '2022-02-22', { kind: 'single', spotify_id: 'mare' })
    expect(pages(albums, [mare], null)).toEqual([['AD MARE', 'mare']])
  })

  it('d’un single d’annonce n’est pas celle de l’album, un mois plus tard', () => {
    const albums = [
      album(1, 'LEMONADE', '2026-05-29', ['us']),
      album(2, 'LEMONADE', '2026-04-29', ['us'], 'single'),
    ]
    const single = listed('LEMONADE', '2026-04-29', { kind: 'single' })
    expect(pages(albums, [single], null)).toEqual([['LEMONADE', null]])
  })

  it('vient de MusicBrainz, sinon de Kpop Wiki, et ne sert qu’une fois', () => {
    const albums = [
      album(1, 'IT’z ICY', '2019-07-29', ['us'], 'ep'),
      album(2, 'THE MOOD', '2013-11-18', ['us'], 'ep'),
      album(3, 'MEMORY', '2013-09-23', ['us'], 'ep'),
    ]
    const brainz = [listed('IT’z ICY', '2022-02-07', { kind: 'ep', spotify_id: 'now' })]
    const wiki = [
      listed('IT’z ICY', '2019-07-29', { kind: 'ep', spotify_id: 'before' }),
      listed('The Mood', '2013-11-18', { kind: 'ep', spotify_id: 'mood' }),
      listed('Memory', '2013-09-23', { kind: 'ep', spotify_id: 'mood' }),
    ]
    expect(pages(albums, brainz, null, wiki)).toEqual([
      ['IT’z ICY', 'now'],
      ['THE MOOD', 'mood'],
      ['MEMORY', null],
    ])
  })

  it('d’un titre où elle est invitée n’est pas celle de son propre single, sorti la veille', () => {
    const albums = [album(1, '我们都很棒', '2025-06-16', ['us'], 'single')]
    const nowz = listed('Fly to the youth', '2025-06-17', { kind: 'single', spotify_id: 'nowz' })
    expect(pages(albums, [nowz], null)).toEqual([['我们都很棒', null]])
    // Le même jour, c'est la traduction : « 집돌이 » de Paul Kim, « quarantine » chez Apple.
    const home = listed('집돌이', '2020-07-09', { kind: 'single', spotify_id: 'home' })
    const quarantine = album(2, 'quarantine', '2020-07-09', ['us'], 'single')
    expect(pages([quarantine], [home], null)).toEqual([['quarantine', 'home']])
  })

  it('« [+ +] », « [× ×] » et « [#] » de LOONA sont trois disques', () => {
    const albums = [
      album(1, '[+ +]', '2018-08-20', ['us'], 'ep'),
      album(2, '[X X]', '2019-02-19', ['us']),
      album(3, '[#]', '2020-02-05', ['us'], 'ep'),
    ]
    const brainz = [
      listed('[× ×]', '2019-02-19', { kind: 'ep', spotify_id: 'x' }),
      listed('[#]', '2020-02-05', { kind: 'ep', spotify_id: 'sharp' }),
    ]
    expect(pages(albums, brainz, null)).toEqual([
      ['[#]', 'sharp'],
      ['[X X]', 'x'],
      ['[+ +]', null],
    ])
  })

  it('sans disque chez Apple ni MusicBrainz, le wiki fait la liste', () => {
    const wiki = [
      listed('Agust D', '2016-08-16', { spotify_id: 'agust' }),
      listed('Agust D (Instrumental)', '2016-08-16', { spotify_id: 'inst' }),
    ]
    expect(pages([], [], null, wiki)).toEqual([['Agust D', 'agust']])
  })
})
