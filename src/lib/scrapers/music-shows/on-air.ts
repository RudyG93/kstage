import { isSungBy } from '@/lib/events/listen'
import { loadHomes } from '@/lib/members/homes'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { ServiceClient } from '@/lib/supabase/service'
import { bearsName, normalize, soloistNamed, withinOneEdit } from '../group-match'
import { unitNamesOnAir } from '../sub-units'

/** Un artiste du site, sous tous les noms qu'un programme peut lui donner. */
export interface GroupRef {
  id: string
  slug: string
  name: string
  /** `groups.name_aliases` : en coréen, sous un ancien nom, ou une de ses sous-unités. */
  aliases: readonly string[]
  /** Les groupes d'un soliste. */
  homes: readonly string[]
  isSolo: boolean
}

/** La page de quelqu'un : la sienne, sinon celle de son groupe. */
interface Bearer {
  page: string
  isOwn: boolean
}

/** Un disque ou un clip de ces dernières semaines. */
interface Release {
  group_id: string | null
  type: string
  title: string
  singers: string | null
}

export interface Roster {
  artists: readonly GroupRef[]
  /** Qui porte chaque nom. */
  bearers: ReadonlyMap<string, readonly Bearer[]>
  releases: readonly Release[]
}

/** Une fiche : la même personne en a une par groupe, reliées par `canonical_id`. */
interface Seat {
  id: string
  group_id: string
  canonical_id: string | null
  stage_name: string
  real_name: string | null
  other_names: string[] | null
  groups: { is_solo: boolean; part_of: string | null }
}

const ALIASES: Record<string, string> = { gidle: 'idle' }

function matchGroup(name: string, artists: readonly GroupRef[]): GroupRef | null {
  const key = normalize(name)
  if (!key) return null
  for (const artist of artists)
    if ([artist.name, artist.slug, ...artist.aliases].some((known) => normalize(known) === key))
      return artist
  const slug = ALIASES[key]
  if (slug) return artists.find((artist) => artist.slug === slug) ?? null
  // Une faute de frappe, pour les noms longs seulement : le carrd a écrit « Heart2Hearts » pour
  // Hearts2Hearts, qui a manqué l'épisode (2026-07-09). Courts, ils se confondent (izna, i-dle).
  if (key.length < 8) return null
  return (
    artists.find((artist) => {
      const known = normalize(artist.name)
      return known.length >= 8 && withinOneEdit(key, known)
    }) ?? null
  )
}

/**
 * Qui porte chaque nom. Jennie a deux fiches, la sienne et celle de BLACKPINK : c'est une seule
 * personne. Comptées deux, aucun membre de groupe n'était reconnu sous son seul nom, et « Kei » a
 * manqué le programme de Show Champion (du 2026-12-30 au 2027-01-02).
 */
export function bearersOf(seats: readonly Seat[]): Map<string, Bearer[]> {
  const ownPage = new Map(
    seats.flatMap(({ id, group_id, groups }) => (groups.is_solo ? [[id, group_id]] : [])),
  )
  const bearers = new Map<string, Bearer[]>()
  for (const { id, canonical_id, group_id, groups, ...names } of seats) {
    const own = ownPage.get(canonical_id ?? id)
    const page = own ?? groups.part_of ?? group_id
    // « 정우 » est le prénom de Jungwoo de NCT, et le nom d'une chanteuse : ses autres noms ne
    // valent que pour qui a sa page.
    const known = own ? [names.real_name, ...(names.other_names ?? [])] : []
    for (const name of [names.stage_name, ...known]) {
      const key = normalize(name ?? '')
      const others = bearers.get(key) ?? []
      if (key && !others.some((other) => other.page === page))
        bearers.set(key, [...others, { page, isOwn: own !== undefined }])
    }
  }
  return bearers
}

/**
 * Qui est-ce, dans un programme ? Un groupe par son nom, une personne par le sien. Si plusieurs le
 * portent, ou s'il n'a pas sa page, il faut qu'il vienne de sortir un disque ou un clip : c'est
 * pour lui qu'on passe à la télé. Sinon on ne devine pas.
 */
export function artistOnAir(
  written: string,
  { artists, bearers, releases }: Roster,
): GroupRef | null {
  const direct = matchGroup(written, artists)
  if (direct && direct.homes.length === 0) return direct

  const [, name = written, inner] = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(written) ?? []
  if (!direct && inner) {
    // « MEMBRE (GROUPE) » : sa propre page s'il en a une, sinon celle de son groupe.
    const group = matchGroup(inner, artists)
    const found = soloistNamed(name, inner, group, artists) ?? group
    if (found) return found
  }

  const pageOf = ({ page }: Bearer) => artists.find(({ id }) => id === page) ?? null
  const people = (bearers.get(normalize(name)) ?? []).filter(({ page }) => page !== direct?.id)
  if (direct) people.push({ page: direct.id, isOwn: true })
  if (people.length === 1 && people[0].isOwn) return pageOf(people[0])

  const isHis = ({ title, type, singers }: Release, group: GroupRef | null) =>
    type === 'mv'
      ? singers !== null && bearsName([name], singers)
      : group !== null && isSungBy([name], title, { name: group.name, artist_slug: null })
  const promoting = people.filter((one) =>
    releases.some(
      (release) => release.group_id === one.page && (one.isOwn || isHis(release, pageOf(one))),
    ),
  )
  return promoting.length === 1 ? pageOf(promoting[0]) : null
}

const DAY_MS = 86_400_000
/** On passe à la télé quelques semaines après sa sortie, parfois quelques jours avant. */
const WEEKS_ON_AIR = 8

export async function loadRoster(supabase: ServiceClient, now = Date.now()): Promise<Roster> {
  const day = (offset: number) => new Date(now + offset * DAY_MS).toISOString()
  const [groups, seats, releases, homes, unitNames] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('groups')
        .select('id, slug, name, name_aliases, is_solo')
        .is('part_of', null)
        .order('id')
        .range(from, to),
    ),
    fetchAllRows<Seat>((from, to) =>
      supabase
        .from('members')
        .select(
          'id, group_id, canonical_id, stage_name, real_name, other_names, groups!inner(is_solo, part_of)',
        )
        .eq('status', 'active')
        .order('id')
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('events')
        .select('group_id, type, title, singers')
        .in('type', ['release', 'mv'])
        .eq('hidden', false)
        .gte('start_at', day(-7 * WEEKS_ON_AIR))
        .lte('start_at', day(21))
        .order('id')
        .range(from, to),
    ),
    loadHomes(supabase),
    unitNamesOnAir(supabase),
  ])
  return {
    artists: groups.map(({ id, slug, name, name_aliases, is_solo }) => ({
      id,
      slug,
      name,
      aliases: [...(name_aliases ?? []), ...(unitNames.get(id) ?? [])],
      homes: homes.get(id) ?? [],
      isSolo: is_solo,
    })),
    bearers: bearersOf(seats),
    releases,
  }
}
