export interface ChannelRow {
  group_id: string | null
  channel_id: string | null
  url: string
  subscriber_count: number | null
}

/**
 * Abonnés YouTube de chaque groupe, sur SA chaîne. Une chaîne partagée par
 * plusieurs groupes est celle du label : HYBE LABELS et ses 83 millions
 * d'abonnés mettaient ses 19 groupes à égalité, devant tout le monde.
 */
export function fansByGroup(rows: readonly ChannelRow[]): Map<string, number> {
  const owners = new Map<string, Set<string>>()
  const channelOf = (row: ChannelRow) => row.channel_id ?? row.url.toLowerCase()
  for (const row of rows) {
    if (!row.group_id) continue
    const groups = owners.get(channelOf(row)) ?? new Set()
    owners.set(channelOf(row), groups.add(row.group_id))
  }

  const fans = new Map<string, number>()
  for (const row of rows) {
    if (!row.group_id || !row.subscriber_count || owners.get(channelOf(row))!.size > 1) continue
    fans.set(row.group_id, Math.max(fans.get(row.group_id) ?? 0, row.subscriber_count))
  }
  return fans
}
