import { expect, it } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { missingOwnLinks, settleChannelLinks } from './own-links'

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
    ['Jennie', 'https://www.youtube.com/channel/jennierubyjane'],
    ['Stray Kids', 'https://www.youtube.com/channel/StrayKids'],
  ])
})

it('un lien vers une chaîne que nous ne lisons pas cède la place à la sienne', () => {
  const youtube = (url: string) => ({ youtube: `https://www.youtube.com/${url}` })
  const found = missingOwnLinks(
    [
      // La chaîne japonaise de BTS, et « T.X.T. », un groupe de rock de 1985.
      artist('BTS', youtube('channel/UCiPNSjTu0sFVUUFfhPCdEsA')),
      artist('TXT', youtube('channel/UCIWEfOdkKenJrWWF8RO1twA')),
      // Écrite par son numéro : c'est bien la sienne.
      artist('aespa', youtube('channel/UC9GtSLeksfK4yuJ_g1lgQbg')),
      // VIVIZ a changé de chaîne : nous lisons aussi la nouvelle, qui ne porte pas son nom.
      artist('VIVIZ', youtube('@ehsbuj.official')),
      // Seulement celle de son label : rien de mieux à proposer.
      artist('DRIPPIN', youtube('@DRIPPIN')),
    ],
    [
      reads('BTS', 'BTS', 82_000_000),
      reads('TXT', 'TXT_bighit', 13_000_000),
      { ...reads('aespa', 'aespa', 9_000_000), channel_id: 'UC9GtSLeksfK4yuJ_g1lgQbg' },
      reads('VIVIZ', 'viviz.official', 900_000),
      reads('VIVIZ', 'ehsbuj.official', 20_000),
      reads('DRIPPIN', 'woolliment', 1_000_000),
    ],
    [],
  )
  expect(found.map(({ artist, url }) => [artist.name, url])).toEqual([
    ['BTS', 'https://www.youtube.com/channel/BTS'],
    ['TXT', 'https://www.youtube.com/channel/TXT_bighit'],
  ])
})

it('chaque lien prend le numéro de sa chaîne, et une chaîne disparue n’est plus montrée', async () => {
  const number = (name: string) => `UC${name}`
  const address = (name: string) => `https://www.youtube.com/channel/${number(name)}`
  const row = (id: string, youtube?: string) => ({
    id,
    links: { instagram: `https://www.instagram.com/${id}`, ...(youtube && { youtube }) },
  })
  const tables = {
    groups: [
      row('aespa', 'https://www.youtube.com/@aespa'),
      row('jini', 'https://www.youtube.com/@jiniyxxn.official'),
      row('closed', address('closed')),
      row('settled', address('settled')),
      row('silent', 'https://www.youtube.com/@silent'),
      row('none'),
    ],
    members: [row('wyatt', 'https://www.youtube.com/@wyatt'), { id: 'bare', links: null }],
    sources: [
      {
        id: '1',
        type: 'youtube_api',
        group_id: 'aespa',
        url: 'https://youtube.com/@AESPA',
        channel_id: number('aespa'),
      },
    ],
  }
  const open = new Set(['aespa', 'settled'].map(number))
  const answers = {
    batch: async (ids: readonly string[]) => ({
      channels: new Map(ids.filter((id) => open.has(id)).map((id) => [id, {}])),
      units: 1,
    }),
    find: async (url: string) => {
      if (url.includes('silent')) throw new Error('503')
      return url.includes('wyatt') ? number('wyatt') : null
    },
  }
  const gone = await settleChannelLinks(fakeDb(tables), 'clé', answers as never)
  expect(gone).toEqual(['https://www.youtube.com/@jiniyxxn.official', address('closed')])
  const linkOf = ({ links }: { links: object | null }) =>
    (links as { youtube?: string } | null)?.youtube
  expect(tables.groups.map(linkOf)).toEqual([
    address('aespa'),
    undefined,
    undefined,
    address('settled'),
    'https://www.youtube.com/@silent',
    undefined,
  ])
  expect(tables.groups[1].links).toEqual({ instagram: 'https://www.instagram.com/jini' })
  expect(tables.members.map(linkOf)).toEqual([address('wyatt'), undefined])

  // YouTube ne répond pas du tout : on ne touche à rien.
  const silent = { ...answers, batch: async () => ({ channels: new Map(), units: 1 }) }
  expect(await settleChannelLinks(fakeDb(tables), 'clé', silent as never)).toEqual([])
  expect(linkOf(tables.groups[0])).toBe(address('aespa'))
})
