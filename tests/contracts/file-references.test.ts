import { execSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Un document ou un commentaire qui cite un fichier disparu envoie le lecteur
 * nulle part. Le ménage du 2026-12-27 en a trouvé une vingtaine, dont des
 * consignes qui demandaient de lancer un script supprimé.
 *
 * Le journal raconte le passé : il a le droit de citer ce qui n'existe plus.
 */
const HISTORY = /^docs\/JOURNAL/
const PATH =
  /(?<![\w/.:-])(?:src|scripts|docs|tests|supabase|public|\.github)\/[\w./[\]()-]*\.(?:tsx?|mjs|js|md|sql|html|json|ya?ml|css)\b/g

/** Le guide abrège : `lib/events/date.ts` pour `src/lib/events/date.ts`. */
const SHORT = /(?<=`)(?:app|components|lib)\/[\w./[\]()-]*\.(?:tsx?|css)(?=`)/g

const tracked = execSync('git ls-files --cached --others --exclude-standard', { encoding: 'utf8' })
  .split('\n')
  .filter((file) => /\.(?:md|tsx?|mjs|ya?ml)$/.test(file))
  .filter((file) => !HISTORY.test(file) && !file.includes('__fixtures__') && existsSync(file))

describe('fichiers cités', () => {
  it('les documents et les commentaires ne citent que des fichiers qui existent', () => {
    const broken = tracked.flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        // `git show <commit>:docs/…` cite exprès un ancien fichier.
        .flatMap((line) => line.match(PATH) ?? [])
        .concat((readFileSync(file, 'utf8').match(SHORT) ?? []).map((path) => `src/${path}`))
        .filter((path) => !existsSync(path))
        .map((path) => `${file} → ${path}`),
    )
    expect([...new Set(broken)]).toEqual([])
  })
})
