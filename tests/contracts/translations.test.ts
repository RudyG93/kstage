import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { fr } from '@/lib/i18n/fr'
import { ja } from '@/lib/i18n/ja'

const SRC = join(process.cwd(), 'src')

const code = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\.|i18n\/(fr|ja)\.ts$/.test(file))
  .map((file) => readFileSync(join(SRC, file), 'utf8'))
  .join('\n')

const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()

describe.each([
  ['français', fr],
  ['japonais', ja],
])('%s', (_, dictionary) => {
  it.each(Object.entries(dictionary))('%s : mêmes trous que l’original', (english, translated) => {
    expect(holes(translated)).toEqual(holes(english))
  })
})

// TypeScript vérifie que chaque langue a les mêmes textes que le français.
describe('textes du site', () => {
  it('ne garde aucun texte que le site n’affiche plus', () => {
    // « 15 characters » est écrit avec une constante dans le code : on cherche
    // alors ce qui suit le nombre.
    const isUsed = (text: string) =>
      code.includes(`'${text}'`) || (/\d/.test(text) && code.includes(text.split(/\d+/).at(-1)!))
    const unused = Object.keys(fr).filter((text) => !isUsed(text))
    expect(unused).toEqual([])
  })
})
