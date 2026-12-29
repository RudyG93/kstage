import { fansByGroup, type ChannelRow } from '@/lib/sources/popularity'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'

/**
 * Qui mérite sa place dans les listes générales. Les autres sont « discrets » :
 * leur page, la recherche et ceux qui les suivent les gardent, l'accueil, le
 * calendrier général, les clips et l'annuaire ne les montrent plus d'office.
 *
 * Aucun critère de genre : PLAVE est virtuel et remplit des stades. C'est le
 * public qui décide, et le robot recompte chaque jour. Pas de fans Deezer ici :
 * ce sont souvent ceux d'un homonyme (« Aura », « Nebula », « Bliss »).
 */
export const KNOWN_SUBS = 50_000
/** Sans sortie depuis un an, il faut avoir laissé plus de traces. */
const KNOWN_SUBS_WHEN_SILENT = 100_000

const YEAR_MS = 365 * 86_400_000

export interface Presence {
  /** De la liste d'origine, choisie à la main. */
  verified: boolean
  /** Déjà passé dans une émission musicale. */
  onTv: boolean
  /** Abonnés de SA chaîne YouTube. */
  subs: number
  lastReleaseAt: string | null
}

export function isKnown({ verified, onTv, subs, lastReleaseAt }: Presence, nowMs = Date.now()) {
  if (verified || onTv) return true
  const silent = !lastReleaseAt || nowMs - Date.parse(lastReleaseAt) > YEAR_MS
  return subs >= (silent ? KNOWN_SUBS_WHEN_SILENT : KNOWN_SUBS)
}

interface Person {
  id: string
  group_id: string
  canonical_id: string | null
}

/**
 * Les discrets : ni connus, ni liés à quelqu'un de connu. MISAMO n'a pas de
 * chaîne, mais ce sont trois membres de TWICE.
 */
export function discreetGroups(
  groupIds: readonly string[],
  known: ReadonlySet<string>,
  people: readonly Person[],
): Set<string> {
  const stars = new Set(
    people.filter((p) => known.has(p.group_id)).map((p) => p.canonical_id ?? p.id),
  )
  const related = new Set(
    people.filter((p) => stars.has(p.canonical_id ?? p.id)).map((p) => p.group_id),
  )
  return new Set(groupIds.filter((id) => !known.has(id) && !related.has(id)))
}

export interface ProminenceSummary {
  discreet: number
  /** Montés au premier plan aujourd'hui. */
  raised: string[]
  /** Passés au second plan. */
  lowered: string[]
  /** Sortis de quarantaine. */
  trusted: string[]
}

/**
 * Un artiste ajouté sans chaîne vérifiée attend en quarantaine : ni notifié, ni référencé. Vu à
 * la télé, suivi, ou lié à quelqu'un de connu, il n'a plus à prouver qu'il existe. Seule la
 * recherche de chaînes l'en sortait : WayV, RM et MISAMO, à qui on avait déjà trouvé la leur,
 * y sont restés quatre mois.
 */
async function endQuarantine(
  supabase: ServiceClient,
  groups: readonly { id: string; name: string; confidence: string }[],
  discreet: ReadonlySet<string>,
): Promise<string[]> {
  const proven = groups.filter((g) => g.confidence === 'candidate' && !discreet.has(g.id))
  if (proven.length === 0) return []
  const { error } = await supabase
    .from('groups')
    .update({ confidence: 'monitored' })
    .in(
      'id',
      proven.map(({ id }) => id),
    )
  if (error) throw new Error(`quarantaine : ${error.message}`)
  return proven.map(({ name }) => name)
}

export async function refreshProminence(supabase: ServiceClient): Promise<ProminenceSummary> {
  const { data: groups, error } = await supabase
    .from('groups')
    .select('id, name, confidence, discreet, discreet_locked')
    .limit(2000)
  if (error) throw new Error(`groupes : ${error.message}`)

  const now = new Date().toISOString()
  const eventsOf = (types: ('music_show' | 'mv' | 'release')[]) =>
    fetchAllRows((from, to) =>
      supabase
        .from('events')
        .select('group_id, start_at')
        .in('type', types)
        .eq('hidden', false)
        .lte('start_at', now)
        .order('id')
        .range(from, to),
    )
  const [stages, releases, channels, people] = await Promise.all([
    eventsOf(['music_show']),
    eventsOf(['mv', 'release']),
    fetchAllRows<ChannelRow>((from, to) =>
      supabase
        .from('sources')
        .select('group_id, channel_id, url, subscriber_count')
        .not('group_id', 'is', null)
        .order('id')
        .range(from, to),
    ),
    fetchAllRows<Person>((from, to) =>
      supabase.from('members').select('id, group_id, canonical_id').order('id').range(from, to),
    ),
  ])

  const onTv = new Set(stages.map(({ group_id }) => group_id))
  const subs = fansByGroup(channels)
  const last = new Map<string, string>()
  for (const { group_id, start_at } of releases)
    if (start_at > (last.get(group_id) ?? '')) last.set(group_id, start_at)

  // Choisi à la main : connu ou non, c'est Rudy qui le dit, ses proches compris.
  const known = new Set(
    groups
      .filter((g) =>
        g.discreet_locked
          ? !g.discreet
          : isKnown({
              verified: g.confidence === 'verified',
              onTv: onTv.has(g.id),
              subs: subs.get(g.id) ?? 0,
              lastReleaseAt: last.get(g.id) ?? null,
            }),
      )
      .map(({ id }) => id),
  )
  const discreet = discreetGroups(
    groups.map(({ id }) => id),
    known,
    people,
  )

  const summary: ProminenceSummary = {
    discreet: discreet.size,
    raised: [],
    lowered: [],
    trusted: await endQuarantine(supabase, groups, discreet),
  }
  for (const [value, list] of [
    [true, summary.lowered],
    [false, summary.raised],
  ] as const) {
    const moved = groups.filter(
      (g) => !g.discreet_locked && g.discreet !== value && discreet.has(g.id) === value,
    )
    if (moved.length === 0) continue
    const { error: failed } = await supabase
      .from('groups')
      .update({ discreet: value })
      .in(
        'id',
        moved.map(({ id }) => id),
      )
    if (failed) throw new Error(`artistes discrets : ${failed.message}`)
    list.push(...moved.map(({ name }) => name))
  }
  return summary
}
