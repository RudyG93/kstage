import type { ServiceClient } from '@/lib/supabase/service'

export type Row = Record<string, unknown>

/** Base minimale en mémoire, le temps d'un test. Une page suffit : `range` ne coupe rien. */
export function fakeDb(
  tables: Record<string, Row[]>,
  /** Ce que la base remplit seule à l'ajout d'une ligne. */
  defaults: Record<string, Row> = {},
) {
  const from = (table: string) => {
    let rows = tables[table] ?? []
    let patch: Row | null = null
    const query = {
      select: () => query,
      update: (values: Row) => ((patch = values), query),
      eq: (column: string, value: unknown) => (
        (rows = rows.filter((r) => r[column] === value)),
        query
      ),
      in: (column: string, values: readonly unknown[]) => (
        (rows = rows.filter((r) => values.includes(r[column]))),
        query
      ),
      lte: (column: string, value: string) => (
        (rows = rows.filter((r) => String(r[column]) <= value)),
        query
      ),
      gte: (column: string, value: string) => (
        (rows = rows.filter((r) => String(r[column]) >= value)),
        query
      ),
      is: (column: string, value: unknown) => (
        (rows = rows.filter((r) => (r[column] ?? null) === value)),
        query
      ),
      insert: (added: Row | Row[]) => {
        const all = (tables[table] ??= [])
        rows = [added].flat().map((row, i) => ({
          id: `new-${table}-${all.length + i}`,
          ...defaults[table],
          ...row,
        }))
        all.push(...rows)
        return query
      },
      order: () => query,
      limit: () => query,
      range: () => query,
      not: (column: string) => ((rows = rows.filter((r) => r[column] != null)), query),
      single: async () => ({ data: rows[0] ?? null }),
      maybeSingle: async () => ({ data: rows[0] ?? null }),
      then: (resolve: (result: { data: Row[]; error: null }) => void) => {
        if (patch) rows.forEach((row) => Object.assign(row, patch))
        resolve({ data: rows, error: null })
      },
    }
    return query
  }
  return { from } as unknown as ServiceClient
}
