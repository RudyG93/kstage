import { globSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

/** « Tout, Clips, Membres, Événements, Groupes » sortait d'un petit écran, en français. */
it('une rangée d’onglets se replie', () => {
  const rigid = globSync('src/app/**/*.tsx').flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/<nav[^>]*className="([^"]*)"/g)]
      .map(([, classes]) => classes.split(/\s+/))
      .filter((classes) => classes.includes('flex') && !classes.includes('justify-between'))
      .filter((classes) => !classes.includes('flex-wrap') && !classes.includes('overflow-x-auto'))
      .map((classes) => `${file}: ${classes.join(' ')}`),
  )
  expect(rigid).toEqual([])
})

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
