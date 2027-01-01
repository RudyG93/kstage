import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

/**
 * `profiles` se lit par tout le monde, avec la clé qui est dans le site : c'est la page publique
 * d'un fan. Le fuseau et la langue y avaient été ajoutés comme des réglages ordinaires, et on
 * pouvait savoir où vit chaque compte (2027-01-02). Un réglage privé va dans `account_settings`.
 */
it('`profiles` n’a que ce que la page publique montre', () => {
  const types = readFileSync(join(process.cwd(), 'src/types/database.ts'), 'utf8')
  const row = /\n {6}profiles: \{\n {8}Row: \{\n([\s\S]*?)\n {8}\}/.exec(types)?.[1] ?? ''
  const columns = [...row.matchAll(/^ {10}(\w+):/gm)].map(([, column]) => column)
  expect(columns).toEqual([
    'avatar_url',
    'bias_member_id',
    'created_at',
    'favorite_group_id',
    'id',
    'username',
  ])
})
