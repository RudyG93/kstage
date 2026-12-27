import { globSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

/**
 * Une grille sans colonne de départ prend la largeur de son plus long texte : le
 * 27/12/2026, un titre de clip faisait déborder l'accueil des petits téléphones.
 * `grid-cols-1` borne la colonne à l'écran.
 */
it('une grille à colonnes sur grand écran en déclare aussi une sur téléphone', () => {
  const unbounded = globSync('src/**/*.tsx').flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/['"`]([^'"`\n]*)['"`]/g)]
      .map(([, classes]) => classes.split(/\s+/))
      .filter(
        (classes) =>
          classes.includes('grid') &&
          classes.some((name) => /^(sm|md|lg|xl):grid-cols-/.test(name)) &&
          !classes.some((name) => /^(grid-cols-|auto-cols-)/.test(name)),
      )
      .map((classes) => `${file}: ${classes.join(' ')}`),
  )
  expect(unbounded).toEqual([])
})
