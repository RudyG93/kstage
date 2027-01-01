import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

/**
 * Chercher un artiste marche pareil partout. Cinq champs avaient chacun leur règle : « skz » ou
 * « 방탄소년단 » répondaient dans l'en-tête, pas dans le choix des groupes (2027-01-02). Un écran
 * qui filtre des noms passe donc par `findByName`.
 */
it('aucun écran ne compare des noms à sa façon', () => {
  const src = join(process.cwd(), 'src')
  const homemade = ['components', 'app']
    .flatMap((dir) =>
      readdirSync(join(src, dir), { recursive: true, encoding: 'utf8' }).map((file) =>
        join(dir, file),
      ),
    )
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file))
    .filter((file) =>
      /toLowerCase\(\)\s*\.includes\(|normalize\([^)]*\)\s*\.includes\(/.test(
        readFileSync(join(src, file), 'utf8'),
      ),
    )
  expect(homemade).toEqual([])
})
