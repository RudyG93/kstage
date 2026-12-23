/** Les `limit` events les plus proches d'une date, un seul par groupe. */
export function pickNearest<T extends { start_at: string; groups: { slug: string } }>(
  events: readonly T[],
  date: string,
  limit: number,
): T[] {
  const gap = (e: T) => Math.abs(Date.parse(e.start_at) - Date.parse(date))
  const byGroup = new Map<string, T>()
  for (const event of events.toSorted((a, b) => gap(a) - gap(b))) {
    if (!byGroup.has(event.groups.slug)) byGroup.set(event.groups.slug, event)
  }
  return [...byGroup.values()].slice(0, limit)
}
