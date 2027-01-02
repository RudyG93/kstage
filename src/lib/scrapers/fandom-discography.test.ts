import { expect, it } from 'vitest'
import { scanFandomDiscography } from './fandom-discography'
import type { fetchLeads } from './kpop-wiki/client'
import { songTitleKey } from './song-key'

const links = (...lines: string[]) => `== Video links ==\n${lines.join('\n')}`
const video = (id: string, label: string) => `* [https://www.youtube.com/watch?v=${id} ${label}]`
const disc = (artist: string, body: string) =>
  `{{Infobox single\n| name = Un disque\n| artist = ${artist}\n| released = August 9, 2022\n}}\n${body}`

const scan = (page: string, wiki: Record<string, string>) =>
  scanFandomDiscography(
    page,
    (async (titles) =>
      new Map(
        titles.flatMap((title) =>
          wiki[title] ? [[title, { title, wikitext: wiki[title], categories: [] }]] : [],
        ),
      )) as typeof fetchLeads,
  )

it('lit toutes ses sorties : « 3D » de Jung Kook était la dix-neuvième', async () => {
  const titles = Array.from({ length: 30 }, (_, i) => `Single ${i}`)
  const wiki = Object.fromEntries(
    titles.map((title, i) => [
      title,
      disc('[[Jung Kook]]', links(video(`video${String(i).padStart(6, '0')}`, 'Music video'))),
    ]),
  )
  wiki['Jung Kook'] = `==Discography==\n${titles.map((title) => `* [[${title}]]`).join('\n')}`
  const { videoIds, clips } = await scan('Jung Kook', wiki)
  expect(videoIds).toHaveLength(30)
  expect(clips.get('video000029')).toBe('alone')
})

it('ne prend pour ses clips que ceux de ses disques, sous le nom que leur donne le wiki', async () => {
  const { videoIds, clips } = await scan('Handong', {
    Handong: '==Discography==\n* [[Atsnsta]]\n* [[Wow Thing]]\n* [[Come Back Home (BTS)]]',
    // Le tournage raconté plus haut que les liens cachait les cinq clips de Huh Yunjin.
    Atsnsta: disc(
      '[[Handong]]',
      `== Music video ==\nTourné à Pékin.\n${links(
        video('NgRWDXrcU30', 'Music video'),
        `*${video('fVgvhAsluwU', 'MV teaser 1')}`,
        video('verticalvid', 'Vertical music video'),
        video('originalvid', 'Original Seo Taiji music video'),
      )}`,
    ),
    'Wow Thing': disc(
      '[[Seulgi]], [[Handong]]',
      links(video('togethervid', '"Wow Thing" music video')),
    ),
    'Come Back Home (BTS)': disc('[[BTS]]', links(video('btsvideo001', 'Music video'))),
  })
  // Le teaser n'est pas demandé à YouTube.
  expect(videoIds).toHaveLength(5)
  expect([...clips]).toEqual([
    ['NgRWDXrcU30', 'alone'],
    ['togethervid', 'together'],
  ])
})

it('date un clip et ses chansons du plus ancien disque, sauf une version sortie plus tard', async () => {
  const on = (day: string, body: string) =>
    disc('[[KARA]]', body).replace('August 9, 2022', `${day} (South Korea)`)
  const list = '== Track list ==\n# "Mister (미스터)" - 3:12\n'
  const { days, songs } = await scan('KARA', {
    KARA: '==Discography==\n* [[Revolution]]\n* [[Mister]]',
    Mister: on('August 11, 2010', list + links(video('mistermv000', 'Music video'))),
    Revolution: on(
      'July 30, 2009',
      list +
        links(
          video('mistermv000', '"Mister" music video'),
          video('misterjapan', 'Japanese version music video'),
        ),
    ),
  })
  expect([...days]).toEqual([['mistermv000', '2009-07-30']])
  expect([...songs]).toEqual([
    ['mister', '2009-07-30'],
    [songTitleKey('미스터'), '2009-07-30'],
  ])
})
