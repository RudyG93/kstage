import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file))
  .map((file) => ({ file, source: readFileSync(join('src', file), 'utf8') }))
const writing = (status: string) =>
  files
    .filter(({ source }) => new RegExp(`\\.update\\([^)]*status: '${status}'`).test(source))
    .map(({ file }) => file)

/**
 * Seul Rudy écarte un artiste. Un nettoyage automatique après 30 jours a fait
 * disparaître A2O LITE, n° 1 en Corée, pendant deux mois sans que rien ne le dise.
 */
describe('aucun robot n’écarte un artiste', () => {
  it('file des émissions : décidé dans l’administration', () => {
    expect(writing('ignored')).toEqual(['lib/debuts/actions.ts'])
  })

  it('file des nouveaux groupes : idem', () => {
    // Le robot peut classer une page Fandom sans artiste dès sa lecture (`insert`),
    // jamais retirer quelqu'un qui attend. Les commentaires signalés ont le même mot.
    expect(writing('dismissed').filter((file) => !file.startsWith('lib/comments/'))).toEqual([
      'lib/debuts/actions.ts',
    ])
  })
})
