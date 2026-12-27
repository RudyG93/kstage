import { expect, it } from 'vitest'
import { appleAlbumOf } from './stores'

const EVERYWHERE = { us: 1, jp: 2, kr: 3, id: 4 }

// Mesuré le 27/12/2026 : avec le numéro américain, 72 disques sur 198 menaient à une page
// morte en Corée, 63 au Japon, 31 en Indonésie.
it.each([
  ['FR', 'https://geo.music.apple.com/album/1'],
  ['BR', 'https://geo.music.apple.com/album/1'],
  [null, 'https://geo.music.apple.com/album/1'],
  ['US', 'https://music.apple.com/us/album/1'],
  ['JP', 'https://music.apple.com/jp/album/2'],
  ['KR', 'https://music.apple.com/kr/album/3'],
  ['TW', 'https://geo.music.apple.com/album/3'],
  ['ID', 'https://music.apple.com/id/album/4'],
  ['PH', 'https://geo.music.apple.com/album/4'],
])('depuis %s : %s', (country, url) => {
  expect(appleAlbumOf(EVERYWHERE, country)?.url).toBe(url)
})

it('absent de chez lui : une boutique où le disque existe, en toutes lettres', () => {
  expect(appleAlbumOf({ us: 1 }, 'ID')?.url).toBe('https://music.apple.com/us/album/1')
  expect(appleAlbumOf({ us: null, jp: 2 }, 'FR')?.url).toBe('https://music.apple.com/jp/album/2')
  expect(appleAlbumOf({ us: null, jp: null }, 'FR')).toBeNull()
})
