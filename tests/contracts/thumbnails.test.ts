import { globSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// Cloudinary compte chaque image une fois par taille, et la limite gratuite est de 25 000 par mois.
// La même photo de groupe existait en 40, 48, 56, 64, 72, 80, 92 et 96 pixels (2027-01-02).
it('une petite vignette est toujours la même image', () => {
  const sized = globSync('src/**/*.tsx').flatMap((path) =>
    [...readFileSync(path, 'utf8').matchAll(/faceCrop\([^)]*?, (\d+), \d+\)/g)]
      .filter(([, width]) => Number(width) <= 96)
      .map(([call]) => `${path} ${call}`),
  )
  expect(sized, 'utiliser `thumbnail`').toEqual([])
})
