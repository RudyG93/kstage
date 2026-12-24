import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { REMEDIES } from './remedies'

const DIR = join(__dirname, 'checks')
const source = readdirSync(DIR)
  .filter((file) => !file.endsWith('.test.ts'))
  .map((file) => readFileSync(join(DIR, file), 'utf8'))
  .join('\n')
const ids = [...source.matchAll(/\bid: '(\w+)',\s+label:/g)].map((match) => match[1])

// Sans remède, un problème compterait dans le total sans s'afficher nulle part.
describe('REMEDIES', () => {
  it('chaque contrôle dit quoi faire', () => {
    expect(ids.length).toBeGreaterThan(20)
    expect(ids.filter((id) => !(id in REMEDIES))).toEqual([])
  })

  it('aucun remède orphelin', () => {
    expect(Object.keys(REMEDIES).filter((id) => !ids.includes(id))).toEqual([])
  })
})
