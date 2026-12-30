import { expect, it } from 'vitest'
import { scanFandomDiscography } from './fandom-discography'
import type { fetchLeads } from './kpop-wiki/client'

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
