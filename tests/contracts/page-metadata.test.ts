import { globSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

/**
 * Partager la page d'une émission montrait la carte de l'accueil, et Facebook y menait : chaque page
 * héritait de son titre et de son adresse. `/shows`, qui déclarait les siens, avait perdu son image
 * (2027-01-02). Le layout dit tout, une fois ; une page ne donne que son titre et sa description.
 */
it('aucune page ne redéclare ce que le layout dit du partage', () => {
  const pages = globSync('src/app/**/{page,layout}.tsx').filter(
    (file) => file !== 'src/app/layout.tsx',
  )
  expect(pages.length).toBeGreaterThan(20)
  expect(
    pages.filter((file) => /\b(?:openGraph|alternates|twitter):/.test(readFileSync(file, 'utf8'))),
  ).toEqual([])
})

it('le layout laisse à chaque page son titre et son adresse', () => {
  const layout = readFileSync('src/app/layout.tsx', 'utf8')
  const [, openGraph] = /openGraph: \{([^}]*)\}/.exec(layout) ?? []
  expect(openGraph).toContain("url: './'")
  expect(openGraph).not.toMatch(/\b(?:title|description)\b/)
  expect(layout).toContain("canonical: './'")
})
