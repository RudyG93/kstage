import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DICTIONARIES } from '@/lib/i18n/dictionaries'
import { fr } from '@/lib/i18n/fr'

const SRC = join(process.cwd(), 'src')

const code = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\.|i18n\/[a-z]{2}\.ts$/.test(file))
  .map((file) => readFileSync(join(SRC, file), 'utf8'))
  .join('\n')

const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()

describe.each(Object.entries(DICTIONARIES))('%s', (_, dictionary) => {
  it.each(Object.entries(dictionary))('%s : mêmes trous que l’original', (english, translated) => {
    expect(holes(translated)).toEqual(holes(english))
  })
})

/** Le site doit être lisible par quelqu'un qui ne lit que sa langue. */
describe('écritures', () => {
  it.each([
    ['ko', /[가-힣]/],
    ['ja', /[ぁ-んァ-ヶ一-龠]/],
  ] as const)('%s : aucune phrase restée en alphabet latin', (locale, script) => {
    const latin = Object.values(DICTIONARIES[locale])
      .map((text) => text.replace(/\{\w+\}/g, ''))
      .filter((text) => /[a-z]{4,}.*[a-z]{4,}/.test(text) && !script.test(text))
    expect(latin).toEqual([])
  })
})

// TypeScript vérifie que chaque langue a les mêmes textes que le français.
describe('textes du site', () => {
  it('aucun titre de page n’ajoute le nom du site : la mise en page s’en charge', () => {
    // « Clip introuvable · KStage · KStage » (2027-01-01).
    expect(Object.keys(fr).filter((text) => text.endsWith('· KStage'))).toEqual([])
  })

  it('ne garde aucun texte que le site n’affiche plus', () => {
    // « 15 characters » est écrit avec une constante dans le code : on cherche
    // alors ce qui suit le nombre.
    const isUsed = (text: string) =>
      code.includes(`'${text}'`) || (/\d/.test(text) && code.includes(text.split(/\d+/).at(-1)!))
    const unused = Object.keys(fr).filter((text) => !isUsed(text))
    expect(unused).toEqual([])
  })
})
