// Remet en place le catalogue depuis une sauvegarde (Admin → Robots → Sauvegarde).
//
//   npx tsx scripts/restore-catalogue.ts catalogue-2027-01-10.json.gz            → compte, n'écrit rien
//   npx tsx scripts/restore-catalogue.ts catalogue-2027-01-10.json.gz --write    → remet tout
//   npx tsx scripts/restore-catalogue.ts catalogue-2027-01-10.json.gz events --write
//
// Rien n'est supprimé. Les comptes ne sont pas dans le fichier.
import { readFileSync } from 'node:fs'
import { loadEnvConfig } from '@next/env'
import {
  CATALOGUE,
  readCatalogue,
  restoreCatalogue,
  unpack,
  type CatalogueTable,
} from '../src/lib/backup/catalogue'
import { createServiceClient } from '../src/lib/supabase/service'

loadEnvConfig(process.cwd())

async function main() {
  const [path, ...rest] = process.argv.slice(2)
  if (!path) throw new Error('Il manque le fichier.')
  const write = rest.includes('--write')
  const named = rest.filter((arg) => arg !== '--write')
  const unknown = named.filter((name) => !(name in CATALOGUE))
  if (unknown.length > 0) throw new Error(`Table inconnue : ${unknown.join(', ')}`)
  const tables = (named.length > 0 ? named : Object.keys(CATALOGUE)) as CatalogueTable[]

  const supabase = createServiceClient()
  const backup = unpack(readFileSync(path))
  const current = await readCatalogue(supabase)
  console.log(`Sauvegarde du ${backup.takenAt}`)
  for (const table of tables) {
    const key = (row: Record<string, unknown>) =>
      CATALOGUE[table].map((column) => row[column]).join('|')
    const now = new Map(current.tables[table].map((row) => [key(row), JSON.stringify(row)]))
    const rows = backup.tables[table]
    const missing = rows.filter((row) => !now.has(key(row))).length
    const changed = rows.filter((row) => {
      const same = now.get(key(row))
      return same !== undefined && same !== JSON.stringify(row)
    }).length
    console.log(`${table} : ${rows.length} lignes, ${missing} disparues, ${changed} changées`)
  }
  if (!write) return console.log('Rien n’est écrit. Ajoute --write pour remettre en place.')
  console.log('Remis :', await restoreCatalogue(supabase, backup, tables))
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
