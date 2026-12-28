import { expect, it } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { linkLabelChannels, missingLabelChannels } from './label-channels'

const artist = (name: string, agency: string, is_solo = false) => ({
  id: name,
  name,
  agency,
  is_solo,
})
const on = (channel_id: string, ...names: string[]) =>
  names.map((group_id) => ({ group_id, channel_id, url: `https://www.youtube.com/@${channel_id}` }))

// Relevé en base le 2026-12-28.
const ARTISTS = [
  artist('TWICE', 'JYP Entertainment'),
  artist('Stray Kids', 'JYP Entertainment'),
  artist('NMIXX', 'JYP Entertainment · SQU4D'),
  artist('oftheblue', 'JYP Entertainment · SQU4D'),
  artist('Lee Know', 'JYP Entertainment', true),
  artist('i-dle', 'Cube Entertainment'),
  artist('Miyeon', 'CUBE Entertainment', true),
  artist('Yuqi', 'Cube Entertainment', true),
  artist('Soyeon', 'CUBE Entertainment', true),
  artist('LIGHTSUM', 'Cube Entertainment'),
]
const SOURCES = [
  ...on('JYPEntertainment', 'TWICE', 'Stray Kids', 'NMIXX'),
  ...on('oftheblue', 'oftheblue'),
  ...on('official_i_dle', 'i-dle', 'Miyeon', 'Yuqi', 'Soyeon'),
]

it('relie un artiste à la chaîne de son agence, et à elle seule', () => {
  const missing = missingLabelChannels(ARTISTS, SOURCES)
  // Quatre artistes de Cube sur la chaîne d'i-dle, mais un seul groupe : c'est la sienne.
  expect(missing.map(({ artist, channelId }) => [artist.name, channelId])).toEqual([
    ['oftheblue', 'JYPEntertainment'],
    ['Lee Know', 'JYPEntertainment'],
  ])
})

it('n’ajoute chaque chaîne qu’une fois', async () => {
  const sources = SOURCES.map((s) => ({ ...s, type: 'youtube_api' }))
  const db = fakeDb({ groups: ARTISTS.map((a) => ({ ...a })), sources })
  expect(await linkLabelChannels(db)).toEqual([
    'oftheblue : JYP Entertainment',
    'Lee Know : JYP Entertainment',
  ])
  expect(await linkLabelChannels(db)).toEqual([])
})
