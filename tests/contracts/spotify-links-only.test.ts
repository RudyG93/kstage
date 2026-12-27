import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

// Les conditions de Spotify (7 janvier 2027) interdisent de garder ses données en base et de les
// relever par robot. Restent les liens et son lecteur intégré, qui se met à jour tout seul.
const FORBIDDEN = /api\.spotify\.com|accounts\.spotify\.com|spotify\.com\/oembed|\bscdn\.co\b/

it('aucune donnée de Spotify : ni son API, ni ses images', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map((file) => join('src', file))
  expect(files.length).toBeGreaterThan(300)
  const guilty = [...files, 'next.config.ts'].filter((file) =>
    FORBIDDEN.test(readFileSync(file, 'utf8')),
  )
  expect(guilty).toEqual([])
})
