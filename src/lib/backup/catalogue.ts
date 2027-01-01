import { gzipSync, gunzipSync } from 'node:zlib'
import type { ServiceClient } from '@/lib/supabase/service'

// L'offre gratuite de Supabase ne sauvegarde rien. Tout ce qui a été fait à la main
// (billets, concerts, portraits, lignes masquées) n'existait qu'à un endroit.

/**
 * Le catalogue, et sa clé : ce que le site montre à tout le monde. Un parent vient
 * avant ses enfants, c'est l'ordre dans lequel on le remet en place.
 */
export const CATALOGUE = {
  groups: ['id'],
  discs: ['group_id', 'mbid'],
  apple_albums: ['group_id', 'album_id'],
  wiki_discs: ['group_id', 'spotify_id'],
  sources: ['id'],
  members: ['id'],
  events: ['id'],
  release_pages: ['event_id'],
  show_episodes: ['id'],
  show_preemptions: ['show_title', 'kst_day'],
  lineup_unmatched: ['name_norm'],
  debut_candidates: ['id'],
} as const satisfies Record<string, readonly string[]>
export type CatalogueTable = keyof typeof CATALOGUE

/** Laissé de côté exprès : les personnes, et les journaux des robots. */
export const LEFT_OUT = [
  ...['profiles', 'account_settings', 'user_follows'],
  ...['user_notification_settings', 'push_subscriptions'],
  ...['comments', 'comment_votes', 'comment_report', 'comment_edit_history'],
  ...['event_ratings', 'mv_like', 'calendar_feeds', 'event_notifications', 'digest_log'],
  ...['feedback', 'rate_limit_hits'],
  ...['product_events', 'scrape_log', 'error_log'],
]

type Row = Record<string, unknown>
export interface Backup {
  takenAt: string
  tables: Record<CatalogueTable, Row[]>
}

const TABLES = Object.keys(CATALOGUE) as CatalogueTable[]
/** Supabase ne rend jamais plus de mille lignes à la fois. */
const PAGE = 1000

async function readAll(supabase: ServiceClient, table: CatalogueTable): Promise<Row[]> {
  const rows: Row[] = []
  for (;;) {
    let query = supabase.from(table).select('*')
    for (const column of CATALOGUE[table]) query = query.order(column as never)
    const { data, error } = await query.range(rows.length, rows.length + PAGE - 1)
    if (error) throw new Error(`${table} : ${error.message}`)
    rows.push(...((data ?? []) as Row[]))
    if ((data ?? []).length < PAGE) return rows
  }
}

export async function readCatalogue(supabase: ServiceClient, now = new Date()): Promise<Backup> {
  const tables = {} as Backup['tables']
  for (const table of TABLES) tables[table] = await readAll(supabase, table)
  // Une base qui répond « vide » ne doit jamais passer pour une sauvegarde réussie.
  const empty = (['groups', 'members', 'events'] as const).filter((t) => tables[t].length === 0)
  if (empty.length > 0) throw new Error(`${empty.join(', ')} : aucune ligne lue`)
  return { takenAt: now.toISOString(), tables }
}

export const pack = (backup: Backup): Buffer => gzipSync(JSON.stringify(backup))
export const unpack = (file: Buffer): Backup => JSON.parse(gunzipSync(file).toString('utf8'))

/** Une sous-unité cite son groupe, une fiche liée cite l'originale : elles passent après. */
const PARENT: Partial<Record<CatalogueTable, string>> = {
  groups: 'part_of',
  members: 'canonical_id',
}
const CHUNK = 500

/**
 * Remet en place les lignes d'une sauvegarde. Rien n'est supprimé : ce qui a été
 * ajouté depuis reste, ce qui a changé ou disparu redevient comme dans le fichier.
 */
export async function restoreCatalogue(
  supabase: ServiceClient,
  backup: Backup,
  only: readonly CatalogueTable[] = TABLES,
): Promise<Partial<Record<CatalogueTable, number>>> {
  const restored: Partial<Record<CatalogueTable, number>> = {}
  for (const table of TABLES.filter((t) => only.includes(t))) {
    const parent = PARENT[table]
    const rows = parent
      ? backup.tables[table].toSorted(
          (a, b) => Number(a[parent] != null) - Number(b[parent] != null),
        )
      : backup.tables[table]
    for (let i = 0; i < rows.length; i += CHUNK) {
      const { error } = await supabase
        .from(table)
        .upsert(rows.slice(i, i + CHUNK) as never, { onConflict: CATALOGUE[table].join(',') })
      if (error) throw new Error(`${table} : ${error.message}`)
    }
    restored[table] = rows.length
  }
  return restored
}
