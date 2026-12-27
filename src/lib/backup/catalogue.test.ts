import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ServiceClient } from '@/lib/supabase/service'
import { CATALOGUE, LEFT_OUT, pack, readCatalogue, restoreCatalogue, unpack } from './catalogue'
import { cloudinarySignature } from './store'

type Row = Record<string, unknown>

/** Rend au plus mille lignes, et refuse un enfant dont le parent manque, comme la vraie. */
function database(tables: Record<string, Row[]>) {
  const keyOf = (row: Row, columns: string) =>
    columns
      .split(',')
      .map((c) => row[c])
      .join('|')
  const from = (table: string) => {
    const query = {
      select: () => query,
      order: () => query,
      range: async (start: number, end: number) => ({
        data: (tables[table] ?? []).slice(start, Math.min(end + 1, start + 1000)),
        error: null,
      }),
      upsert: async (rows: Row[], { onConflict }: { onConflict: string }) => {
        const all = (tables[table] ??= [])
        for (const row of rows) {
          const parent = row.part_of ?? row.canonical_id
          if (parent && !all.some((r) => r.id === parent)) {
            return { error: { message: `parent ${String(parent)} absent` } }
          }
          const i = all.findIndex((r) => keyOf(r, onConflict) === keyOf(row, onConflict))
          if (i < 0) all.push(row)
          else all[i] = row
        }
        return { error: null }
      },
    }
    return query
  }
  return { from } as unknown as ServiceClient
}

const catalogue = () => ({
  groups: [
    { id: 'moon', name: 'tripleS Moon', part_of: 'triples' },
    { id: 'triples', name: 'tripleS', part_of: null },
  ],
  members: [
    { id: 'm2', stage_name: 'Jeon Somi', canonical_id: 'm1' },
    { id: 'm1', stage_name: 'Somi', canonical_id: null },
  ],
  events: Array.from({ length: 2345 }, (_, i) => ({ id: `e${i}`, title: `「夜」 ${i}` })),
  show_preemptions: [{ show_title: 'Inkigayo', kst_day: '2027-01-03' }],
})

describe('la sauvegarde du catalogue', () => {
  it('se remet en place à l’identique dans une base vidée', async () => {
    const before = catalogue()
    const file = pack(await readCatalogue(database(before)))

    const lost: Record<string, Row[]> = {}
    await restoreCatalogue(database(lost), unpack(file))

    expect(lost.events).toHaveLength(2345)
    expect(lost.events).toEqual(before.events)
    expect(new Set(lost.groups)).toEqual(new Set(before.groups))
    expect(new Set(lost.members)).toEqual(new Set(before.members))
  })

  it('rend sa valeur à une ligne abîmée, et garde ce qui est venu depuis', async () => {
    const file = pack(await readCatalogue(database(catalogue())))
    const now: Record<string, Row[]> = catalogue()
    now.events[7].title = null
    now.events.push({ id: 'neuf', title: 'Sorti ce matin' })

    await restoreCatalogue(database(now), unpack(file), ['events'])

    expect(now.events[7].title).toBe('「夜」 7')
    expect(now.events.at(-1)).toEqual({ id: 'neuf', title: 'Sorti ce matin' })
  })

  it('refuse de sauvegarder une base qui répond vide', async () => {
    await expect(readCatalogue(database({ groups: [{ id: 'a' }] }))).rejects.toThrow(
      /members, events/,
    )
  })
})

describe('ce qui part dans le fichier', () => {
  const types = readFileSync('src/types/database.ts', 'utf8')
  const tables = types.slice(types.indexOf('Tables: {'), types.indexOf('Views: {'))
  const blocks = tables.split(/^ {6}(?=\w+: \{$)/m).slice(1)
  const named = new Map(blocks.map((block) => [block.slice(0, block.indexOf(':')), block]))

  it('chaque table est sauvegardée, ou laissée de côté exprès', () => {
    expect([...named.keys()].sort()).toEqual([...Object.keys(CATALOGUE), ...LEFT_OUT].sort())
  })

  it('aucune donnée de personne', () => {
    const personal = Object.keys(CATALOGUE).filter((table) =>
      /\b(user_id|anon_id|reviewed_by|email|username)\b/.test(named.get(table)!),
    )
    expect(personal).toEqual([])
  })
})

it('signe comme l’exemple de la documentation de Cloudinary', () => {
  const params = {
    timestamp: '1315060510',
    public_id: 'sample_image',
    eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop',
  }
  expect(cloudinarySignature(params, 'abcd')).toBe('bfd09f95f331f558cbd1320e67aa8d488770583e')
})
