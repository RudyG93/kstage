import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

/**
 * Supabase ne rend jamais plus de mille lignes. On lit donc les grandes tables par pages, et sans
 * ordre la base peut rendre deux fois une ligne et en oublier une autre : le plan du site et quatre
 * robots lisaient ainsi (2027-01-02).
 */
it('une table lue par pages l’est dans un ordre', () => {
  const unordered = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file))
    .flatMap((file) => {
      const source = readFileSync(join('src', file), 'utf8')
      return [...source.matchAll(/\.range\(/g)].flatMap(({ index }) => {
        const query = source.slice(source.lastIndexOf('.from(', index), index)
        const line = source.slice(0, index).split('\n').length
        return query.includes('order(') ? [] : [`${file}:${line}`]
      })
    })
  expect(unordered).toEqual([])
})
