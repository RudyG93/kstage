import { globSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

/**
 * Sans réseau, une action du serveur lève une erreur, et React remplace toute la page par l'écran
 * d'erreur : le commentaire, le pseudo, le mot de passe qu'on venait d'écrire avec (2027-01-02).
 * `reachable(action)` et `useServerForm(action)` répondent toujours.
 */
it('le navigateur n’appelle jamais une action du serveur sans filet', () => {
  const bare = globSync('src/{app,components}/**/*.tsx')
    .filter((file) => !/\.test\.|\/admin\//.test(file))
    .flatMap((file) => {
      const text = readFileSync(file, 'utf8')
      if (!/^['"]use client['"]/.test(text)) return []
      const actions = [...text.matchAll(/import \{([^}]*)\} from '@\/lib\/[\w/-]*actions'/g)]
        .flatMap(([, names]) => names.split(','))
        .map((name) => name.trim())
        .filter((name) => name && !name.startsWith('type '))
      return actions
        .filter((name) => new RegExp(`\\b${name}\\(|useActionState\\b`).test(text))
        .map((name) => `${file}: ${name}`)
    })
  expect(bare).toEqual([])
})
