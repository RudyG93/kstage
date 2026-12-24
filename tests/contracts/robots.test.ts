import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { USER_AGENT } from '@/lib/user-agent'

const files = ['src', 'scripts'].flatMap((root) =>
  readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.(ts|tsx|mjs)$/.test(file) && !/\.test\./.test(file))
    .map((file) => ({
      file: join(root, file),
      source: readFileSync(join(root, file), 'utf8'),
    })),
)

/**
 * Six modules se présentaient comme « Chrome 124 ». Depuis septembre, Fandom
 * refusait ce déguisement : toutes les images échouaient, et personne ne pouvait
 * nous écrire. Un robot se nomme, et laisse une adresse.
 */
describe('nos robots disent qui ils sont', () => {
  it('aucun ne se fait passer pour un navigateur', () => {
    expect(files.filter(({ source }) => /Mozilla\/\d/.test(source)).map((f) => f.file)).toEqual([])
  })

  it('tous portent la même identité', () => {
    const own = files
      .filter(({ source }) => /['"]user-agent['"]:(?!\s*USER_AGENT)/i.test(source))
      .map((f) => f.file)
    // Le contrôle des mots de passe divulgués n'est pas un robot de lecture.
    expect(own).toEqual(['src/lib/auth/leaked-password.ts'])
  })

  it('elle donne une adresse', () => {
    expect(USER_AGENT).toMatch(/^KStageBot\/[\d.]+ \(\+https:\/\/kstage\.vercel\.app\)$/)
  })
})
