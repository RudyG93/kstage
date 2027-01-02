import { globSync, readFileSync } from 'node:fs'
import ts from 'typescript'
import { expect, it } from 'vitest'

// La base rend mille lignes au plus, sans rien dire du reste. Les membres ont dépassé ce nombre
// en août 2026 ; les artistes sont passés de 455 à 741 le 2027-01-02, et vingt lectures les
// prenaient tous d'un coup. Le mille et unième aurait disparu des listes et des robots.
const WHOLE = new Set(['groups', 'members', 'sources'])
/** Ce qui borne une lecture : une page, un nombre, ou quelqu'un de précis. */
const BOUND = new Set(['range', 'limit', 'single', 'maybeSingle', 'in'])
const PRECISE = /^'(?:id|slug|artist_slug|group_id|canonical_id|channel_id|type)'$/

interface Call {
  name: string
  args: readonly ts.Expression[]
}

/** `supabase.from('groups').select('id').order('id')` → from, select, order. */
function chainOf(from: ts.CallExpression): Call[] {
  const calls: Call[] = []
  let node: ts.Node = from
  for (;;) {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression))
      calls.push({ name: node.expression.name.text, args: node.arguments })
    const parent: ts.Node = node.parent
    if (ts.isPropertyAccessExpression(parent) && parent.expression === node) node = parent
    else if (ts.isCallExpression(parent) && parent.expression === node) node = parent
    else return calls
  }
}

const isBounded = ({ name, args }: Call) =>
  BOUND.has(name) ||
  (name === 'eq' && PRECISE.test(args[0]?.getText() ?? '')) ||
  (name === 'select' && /head/.test(args[1]?.getText() ?? ''))

function unboundedReads(path: string): string[] {
  const file = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true)
  const found: string[] = []
  const visit = (node: ts.Node) => {
    const [arg] = ts.isCallExpression(node) ? node.arguments : []
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'from' &&
      arg &&
      ts.isStringLiteral(arg) &&
      WHOLE.has(arg.text)
    ) {
      const calls = chainOf(node)
      if (calls[1]?.name === 'select' && !calls.some(isBounded)) {
        const { line } = file.getLineAndCharacterOfPosition(node.getStart())
        found.push(`${path}:${line + 1} (${arg.text})`)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return found
}

const files = globSync('src/**/*.{ts,tsx}').filter((path) => !/\.test\.tsx?$/.test(path))

it('une table entière se lit page par page', () => {
  expect(files.flatMap(unboundedReads)).toEqual([])
})

// « .limit(1000) » est le plafond de la base, pas une limite : elle coupe là, sans le dire. Et
// « .limit(2000) » en rend mille aussi. Vingt-deux lectures s'y fiaient (2027-01-02).
it('aucune limite n’atteint mille lignes', () => {
  const limits = files.flatMap((path) =>
    readFileSync(path, 'utf8')
      .split('\n')
      .flatMap((line, i) => {
        const limit = /^(?!\s*\*).*\.limit\(([\d_]+)\)/.exec(line)?.[1].replaceAll('_', '')
        return Number(limit) >= 1000 ? [`${path}:${i + 1}`] : []
      }),
  )
  expect(limits).toEqual([])
})

// Lue avec les cookies d'un visiteur, une liste ne peut pas resservir au suivant. Tous les artistes,
// tous les concerts et tous les anniversaires partaient ainsi à chaque page : 200 Ko à la fois, sur
// les 5 Go que la base offre par mois (2027-01-02). Ce qui est à tout le monde se lit avec
// `createPublicClient`, et se garde avec `sharedCache`.
it('une table entière ne se lit pas pour un seul visiteur', () => {
  const reads = (node: ts.Node, names: readonly string[]) => {
    const text = node.getText()
    return names.some((name) => text.includes(`${name}(`))
  }
  const found = files
    .filter((path) => !path.includes('/admin'))
    .flatMap((path) => {
      const source = readFileSync(path, 'utf8')
      if (!source.includes("'@/lib/supabase/server'")) return []
      const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true)
      const nameOf = (statement: ts.Statement) =>
        ts.isVariableStatement(statement)
          ? statement.declarationList.declarations[0].name.getText()
          : ts.isFunctionDeclaration(statement)
            ? (statement.name?.text ?? '')
            : ''
      // `allGroups(supabase)` lit toute la table pour qui l'appelle.
      const wholeReaders = file.statements
        .filter((statement) => reads(statement, ['fetchAllRows']))
        .map(nameOf)
        .filter(Boolean)
      return file.statements
        .filter(
          (statement) =>
            reads(statement, ['fetchAllRows', ...wholeReaders]) &&
            reads(statement, ['await createClient']),
        )
        .map((statement) => `${path} ${nameOf(statement)}`)
    })
  expect(found).toEqual([])
})
