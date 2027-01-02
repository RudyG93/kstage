import type { ServiceClient } from '@/lib/supabase/service'

export type Row = Record<string, unknown>

const one = (row: Row | undefined) => {
  const answer = Promise.resolve({ data: row ?? null })
  return Object.assign(answer, { throwOnError: () => answer })
}

/** Base minimale en mémoire, le temps d'un test. Une page suffit : `range` ne coupe rien. */
export function fakeDb(
  tables: Record<string, Row[]>,
  /** Ce que la base remplit seule à l'ajout d'une ligne. */
  defaults: Record<string, Row> = {},
) {
  const from = (table: string) => {
    let rows = tables[table] ?? []
    let patch: Row | null = null
    let isDeleting = false
    const query = {
      select: () => query,
      update: (values: Row) => ((patch = values), query),
      delete: () => ((isDeleting = true), query),
      upsert: async (
        sent: Row[],
        { onConflict, ignoreDuplicates }: { onConflict: string; ignoreDuplicates?: boolean },
      ) => {
        const all = (tables[table] ??= [])
        const keyOf = (row: Row) => JSON.stringify(onConflict.split(',').map((c) => row[c]))
        // Comme la vraie base : la même ligne deux fois dans un envoi, et tout l'envoi est refusé.
        if (!ignoreDuplicates && new Set(sent.map(keyOf)).size < sent.length)
          return { error: { message: 'cannot affect row a second time' } }
        for (const row of sent) {
          const known = all.find((r) => keyOf(r) === keyOf(row))
          if (!known) all.push({ ...row })
          else if (!ignoreDuplicates) Object.assign(known, row)
        }
        return { error: null }
      },
      eq: (column: string, value: unknown) => (
        (rows = rows.filter((r) => r[column] === value)),
        query
      ),
      neq: (column: string, value: unknown) => (
        (rows = rows.filter((r) => r[column] !== value)),
        query
      ),
      in: (column: string, values: readonly unknown[]) => (
        (rows = rows.filter((r) => values.includes(r[column]))),
        query
      ),
      contains: (column: string, values: readonly unknown[]) => (
        (rows = rows.filter((r) => values.every((v) => (r[column] as unknown[])?.includes(v)))),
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
      lt: (column: string, value: string) => (
        (rows = rows.filter((r) => String(r[column]) < value)),
        query
      ),
      is: (column: string, value: unknown) => (
        (rows = rows.filter((r) => (r[column] ?? null) === value)),
        query
      ),
      /** « colonne.is.null,colonne.neq.valeur » : les deux formes dont on se sert. */
      or: (conditions: string) => {
        const tests = conditions.split(',').map((c) => c.split('.'))
        rows = rows.filter((r) =>
          tests.some(([column, operator, value]) =>
            operator === 'is' ? r[column] == null : r[column] != null && r[column] !== value,
          ),
        )
        return query
      },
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
      throwOnError: () => query,
      not: (column: string) => ((rows = rows.filter((r) => r[column] != null)), query),
      single: () => one(rows[0]),
      maybeSingle: () => one(rows[0]),
      then: (resolve: (result: { data: Row[]; error: null }) => void) => {
        if (patch) rows.forEach((row) => Object.assign(row, patch))
        if (isDeleting) tables[table] = (tables[table] ?? []).filter((row) => !rows.includes(row))
        resolve({ data: rows, error: null })
      },
    }
    return query
  }
  /** `tables['une_fonction']` : ce que rend cette fonction de la base. */
  const rpc = async (name: string) => ({ data: tables[name] ?? [], error: null })
  return { from, rpc } as unknown as ServiceClient
}
