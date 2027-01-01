import { globSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// Le calendrier bloquait un téléphone deux secondes et demie (2027-01-02) : il fabriquait un
// format de date à chaque date lue, et se redessinait cinq fois en entier.
const sources = globSync('src/**/*.{ts,tsx}')
  .filter((file) => !file.includes('.test.'))
  .map((file) => ({ file, text: readFileSync(file, 'utf8') }))

it('un format de date, de nombre ou de pays ne se construit qu’à un endroit', () => {
  const builders = sources.filter(({ text }) =>
    /new Intl\.(DateTimeFormat|NumberFormat|DisplayNames)\b|\.toLocale(Date|Time)?String\(/.test(
      text,
    ),
  )
  expect(builders.map(({ file }) => file)).toEqual(['src/lib/i18n/formats.ts'])
})

it('aucun composant ne désactive une règle des hooks', () => {
  // Le compilateur de React saute alors tout le composant, sans rien dire : plus rien n'y est
  // gardé d'un rendu à l'autre.
  const skipped = sources.filter(({ text }) => /eslint-disable[^\n]*react-hooks/.test(text))
  expect(skipped.map(({ file }) => file)).toEqual([])
})
