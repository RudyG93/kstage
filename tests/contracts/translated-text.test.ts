import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { expect, it } from 'vitest'

/**
 * Un texte écrit en dur dans une page resterait en anglais pour tout le monde,
 * sans que rien ne le signale. Tout passe par `t('…')` (docs/CODE_GUIDE.md).
 */

// Administration : un seul lecteur. Images de partage : lues par des robots.
// Pages légales : un texte par langue, dans la page. global-error : dernier
// recours, s'affiche même quand le reste est en panne.
const NOT_TRANSLATED =
  /^app\/(admin|about|terms|privacy)\/|opengraph-image|global-error|^components\/admin/
const NAMES = new Set([
  // La mention que KOPIS impose, mot pour mot.
  '(재)예술경영지원센터 공연예술통합전산망 (www.kopis.or.kr)',
  'K',
  'Stage',
  'KStage.',
  'KST',
  'Kpop Wiki',
  'Wikipedia',
  'Soompi',
  'MusicBrainz',
  'CC BY-SA',
  'Admin',
  'your_handle',
])
const SPOKEN = new Set(['aria-label', 'placeholder', 'title', 'label', 'description'])

const SRC = join(process.cwd(), 'src')

function rawTexts(file: string): string[] {
  const source = ts.createSourceFile(
    file,
    readFileSync(join(SRC, file), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  )
  const found: string[] = []
  const visit = (node: ts.Node) => {
    const text = ts.isJsxText(node)
      ? node.text
      : ts.isJsxAttribute(node) && SPOKEN.has(node.name.getText()) && node.initializer
        ? ts.isStringLiteral(node.initializer)
          ? node.initializer.text
          : ''
        : ''
    const clean = text.replace(/&\w+;/g, '').trim()
    if (/[a-z]{2,}/i.test(clean) && !NAMES.has(clean)) found.push(`${file} : ${clean}`)
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

it('aucun texte visible n’est écrit en dur', () => {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => file.endsWith('.tsx') && !file.includes('.test.'))
    .filter((file) => !NOT_TRANSLATED.test(file))
  expect(files.flatMap(rawTexts)).toEqual([])
})
