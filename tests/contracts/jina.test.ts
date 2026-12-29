import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

// Jina a changé sa façon d'écrire les pages le 29 décembre 2026, et trois lecteurs l'appelaient
// chacun de leur côté. Un seul endroit l'appelle, et remet le texte en clair pour tous.
it('Jina ne se lit que par fetchViaJina', () => {
  const callers = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map((file) => join('src', file))
    .filter((file) => readFileSync(file, 'utf8').includes('https://r.jina.ai/'))
  expect(callers).toEqual([join('src', 'lib/scrapers/music-shows/jina-fetch.ts')])
})
