import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { Database } from '@/types/database'
import { channelOwners, teamsOf, type Channel, type Person } from './owners'

interface ChannelRow extends Channel {
  subscriber_count: number | null
}

/**
 * Abonnés YouTube de chaque artiste, sur SA chaîne. Celle d'un label ne compte pas : HYBE LABELS
 * et ses 83 millions d'abonnés mettaient ses 19 groupes à égalité, devant tout le monde.
 */
export function fansByGroup(
  rows: readonly ChannelRow[],
  people: readonly Person[],
): Map<string, number> {
  const ownerOf = channelOwners(rows, people)
  const fans = new Map<string, number>()
  for (const row of rows) {
    const owner = ownerOf(row)
    if (!owner || !row.subscriber_count) continue
    fans.set(owner, Math.max(fans.get(owner) ?? 0, row.subscriber_count))
  }
  return fans
}

/**
 * Le même compte, pour classer : chacun a au moins sa part de la chaîne de son groupe. Jung Kook, V
 * ou Nayeon n'en ont pas à eux, comme 131 solistes sur 217 : ils fermaient la liste « populaires ».
 * Jennie n'avait que sa chaîne VEVO, et 27 000 abonnés. Un septième de BTS, un quart de
 * BLACKPINK : l'ordre qu'un fan attend.
 */
export function fansForRanking(
  fans: ReadonlyMap<string, number>,
  people: readonly Person[],
): Map<string, number> {
  const teams = teamsOf(people)
  const ranked = new Map(fans)
  for (const [artist, team] of teams) {
    for (const [group, count] of fans) {
      const all = teams.get(group)
      if (!all || group === artist) continue
      const share = (count * [...team].filter((person) => all.has(person)).length) / all.size
      if (share > (ranked.get(artist) ?? 0)) ranked.set(artist, Math.round(share))
    }
  }
  return ranked
}

async function loadCounts(supabase: SupabaseClient<Database>) {
  const [channels, people] = await Promise.all([
    fetchAllRows<ChannelRow>((from, to) =>
      supabase
        .from('sources')
        .select('group_id, channel_id, url, subscriber_count')
        // Sans compte encore, la ligne dit tout de même qui lit cette chaîne.
        .not('group_id', 'is', null)
        .order('id')
        .range(from, to),
    ),
    loadPeople(supabase),
  ])
  return { fans: fansByGroup(channels, people), people }
}

/** Les abonnés de chacun, sur sa chaîne. */
export const loadFans = async (supabase: SupabaseClient<Database>) =>
  (await loadCounts(supabase)).fans

/** De quoi classer tout le monde, du plus suivi au moins suivi. */
export async function loadRanking(supabase: SupabaseClient<Database>) {
  const { fans, people } = await loadCounts(supabase)
  return fansForRanking(fans, people)
}

export const loadPeople = (supabase: SupabaseClient<Database>): Promise<Person[]> =>
  fetchAllRows<Person>((from, to) =>
    supabase.from('members').select('id, group_id, canonical_id').order('id').range(from, to),
  )
