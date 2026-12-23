import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { fr } from '@/lib/i18n/fr'

const SRC = join(process.cwd(), 'src')

const code = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\.|i18n\/fr\.ts$/.test(file))
  .map((file) => readFileSync(join(SRC, file), 'utf8'))
  .join('\n')

const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()

describe('français', () => {
  it.each(Object.entries(fr))('%s : mêmes trous que l’original', (english, french) => {
    expect(holes(french)).toEqual(holes(english))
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
