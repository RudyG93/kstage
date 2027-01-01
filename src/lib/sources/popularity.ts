import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { Database } from '@/types/database'

export interface ChannelRow {
  group_id: string | null
  channel_id: string | null
  url: string
  subscriber_count: number | null
}

/** Une ligne de `members` : Rosé, chez BLACKPINK, renvoie à sa page à elle. */
export interface Person {
  id: string
  group_id: string
  canonical_id: string | null
}

/**
 * Abonnés YouTube de chaque groupe, sur SA chaîne. Une chaîne partagée par
 * plusieurs groupes est celle du label : HYBE LABELS et ses 83 millions
 * d'abonnés mettaient ses 19 groupes à égalité, devant tout le monde.
 *
 * Sauf si les autres ne sont que ses membres : quand Rosé, Jennie et Lisa ont eu leur page, la
 * chaîne de BLACKPINK a passé pour celle d'un label, et ses 102 millions d'abonnés pour zéro.
 */
export function fansByGroup(
  rows: readonly ChannelRow[],
  people: readonly Person[],
): Map<string, number> {
  const teams = new Map<string, Set<string>>()
  for (const { id, group_id, canonical_id } of people) {
    teams.set(group_id, (teams.get(group_id) ?? new Set()).add(canonical_id ?? id))
  }
  const isPartOf = (other: string, group: string) => {
    const team = teams.get(other)
    return team !== undefined && [...team].every((person) => teams.get(group)?.has(person))
  }

  const sharers = new Map<string, Set<string>>()
  const channelOf = (row: ChannelRow) => row.channel_id ?? row.url.toLowerCase()
  for (const row of rows) {
    if (!row.group_id) continue
    sharers.set(channelOf(row), (sharers.get(channelOf(row)) ?? new Set()).add(row.group_id))
  }

  const fans = new Map<string, number>()
  for (const row of rows) {
    const { group_id, subscriber_count } = row
    if (!group_id || !subscriber_count) continue
    const others = [...sharers.get(channelOf(row))!].filter((id) => id !== group_id)
    if (!others.every((other) => isPartOf(other, group_id))) continue
    fans.set(group_id, Math.max(fans.get(group_id) ?? 0, subscriber_count))
  }
  return fans
}

/** Le même compte, lu en base. */
export async function loadFans(supabase: SupabaseClient<Database>): Promise<Map<string, number>> {
  const [channels, people] = await Promise.all([
    fetchAllRows<ChannelRow>((from, to) =>
      supabase
        .from('sources')
        .select('group_id, channel_id, url, subscriber_count')
        // Sans compte encore, la ligne dit tout de même que la chaîne est partagée.
        .not('group_id', 'is', null)
        .order('id')
        .range(from, to),
    ),
    fetchAllRows<Person>((from, to) =>
      supabase.from('members').select('id, group_id, canonical_id').order('id').range(from, to),
    ),
  ])
  return fansByGroup(channels, people)
}
