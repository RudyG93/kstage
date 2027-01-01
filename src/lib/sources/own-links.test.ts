import { expect, it } from 'vitest'
import { missingOwnLinks } from './own-links'

const artist = (id: string, links: Record<string, string> | null = null) => ({
  id,
  name: id,
  links,
})
const reads = (group_id: string, handle: string, subscriber_count: number) => ({
  group_id,
  channel_id: handle,
  url: `https://www.youtube.com/@${handle}`,
  subscriber_count,
})

it('la page d’un artiste mène à sa chaîne, pas à celle de son groupe ni de son label', () => {
  const found = missingOwnLinks(
    [
      artist('Blackpink', { youtube: 'https://www.youtube.com/@BLACKPINK' }),
      artist('Jennie', { instagram: 'https://www.instagram.com/jennierubyjane' }),
      artist('Lee Know'),
      artist('Stray Kids'),
      artist('Heejin'),
      artist('Chen'),
      artist('NMIXX'),
    ],
    [
      reads('Blackpink', 'BLACKPINK', 102_000_000),
      reads('Jennie', 'BLACKPINK', 102_000_000),
      // Ses deux chaînes : la plus suivie.
      reads('Jennie', 'JennieRubyJaneVEVO', 27_600),
      reads('Jennie', 'jennierubyjane', 18_800_000),
      reads('Stray Kids', 'StrayKids', 26_100_000),
      reads('Lee Know', 'StrayKids', 26_100_000),
      reads('Stray Kids', 'JYPEntertainment', 32_400_000),
      reads('NMIXX', 'JYPEntertainment', 32_400_000),
      // Nous n'avons ni LOONA ni d'autre artiste d'INB100 : ces chaînes n'ont qu'un lecteur.
      reads('Heejin', 'loonatheworld', 1_880_000),
      reads('Chen', 'inb100_official', 311_000),
    ],
    [
      { id: 'bp-jennie', group_id: 'Blackpink', canonical_id: 'jennie' },
      { id: 'bp-lisa', group_id: 'Blackpink', canonical_id: null },
      { id: 'jennie', group_id: 'Jennie', canonical_id: null },
      { id: 'skz-know', group_id: 'Stray Kids', canonical_id: 'know' },
      { id: 'skz-han', group_id: 'Stray Kids', canonical_id: null },
      { id: 'know', group_id: 'Lee Know', canonical_id: null },
      { id: 'lily', group_id: 'NMIXX', canonical_id: null },
    ],
  )
  expect(found.map(({ artist, url }) => [artist.name, url])).toEqual([
    ['Jennie', 'https://www.youtube.com/@jennierubyjane'],
    ['Stray Kids', 'https://www.youtube.com/@StrayKids'],
  ])
})
