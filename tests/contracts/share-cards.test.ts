import { globSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// Six fichiers recopiés dessinaient chacun leur image de partage : une correction en oubliait cinq.
it('toutes les images de partage passent par la même carte', () => {
  const files = globSync('src/app/**/opengraph-image.tsx')
  expect(files.length).toBeGreaterThan(5)
  const own = files.filter((file) => {
    const code = readFileSync(file, 'utf8')
    return code.includes('ImageResponse') || !code.includes('shareCard(')
  })
  expect(own).toEqual([])
})
