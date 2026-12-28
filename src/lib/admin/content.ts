import { COMMONS_KEY, isChosenByHand } from '@/lib/images/portraits'
import { sanitizeIlike } from '@/lib/search/queries'
import { createServiceClient } from '@/lib/supabase/service'
import type { Database } from '@/types/database'

export type EventType = Database['public']['Enums']['event_type']

export interface AdminEvent {
  id: string
  title: string
  type: EventType
  start_at: string
  hidden: boolean
  group: string
}

interface AdminMember {
  id: string
  groupId: string
  name: string
  detail: string
  photo: string | null
}

export interface AdminGroup {
  id: string
  slug: string
  name: string
  image_url: string | null
  banner_url: string | null
  discreet: boolean
  discreet_locked: boolean
}

const MAX_GROUPS = 5
const MAX_MEMBERS = 24
const MAX_EVENTS = 40

export interface ContentResults {
  groups: AdminGroup[]
  members: AdminMember[]
  events: AdminEvent[]
}

/**
 * Une saisie, tout ce qui se corrige : les groupes trouvés, leurs membres, et
 * leurs événements (masqués compris), plus ceux dont le nom contient la saisie.
 * Service role : un groupe sans image est invisible autrement. Page gardée.
 */
export async function searchContent(query: string): Promise<ContentResults> {
  const supabase = createServiceClient()
  const like = `%${sanitizeIlike(query)}%`

  const { data: groups } = await supabase
    .from('groups')
    .select('id, slug, name, image_url, banner_url, debut_date, discreet, discreet_locked')
    .ilike('name', like)
    .order('name')
    .limit(50)
  // « ive » doit montrer IVE avant « Alive » : le nom exact d'abord, puis le plus court.
  const found = (groups ?? [])
    .sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name))
    .slice(0, MAX_GROUPS)
  const ids = found.map((group) => group.id)

  const memberFields =
    'id, group_id, stage_name, photo_url, photo_source_key, groups!inner(name)' as const
  const eventFields = 'id, title, type, start_at, hidden, groups!inner(name)' as const
  const [byName, ofGroups, byTitle, groupEvents] = await Promise.all([
    supabase.from('members').select(memberFields).ilike('stage_name', like).limit(MAX_MEMBERS),
    supabase.from('members').select(memberFields).in('group_id', ids).limit(MAX_MEMBERS),
    supabase
      .from('events')
      .select(eventFields)
      .ilike('title', like)
      .order('start_at', { ascending: false })
      .limit(MAX_EVENTS),
    supabase
      .from('events')
      .select(eventFields)
      .in('group_id', ids)
      .order('start_at', { ascending: false })
      .limit(MAX_EVENTS),
  ])

  return {
    groups: found,
    members: unique([...(byName.data ?? []), ...(ofGroups.data ?? [])])
      .slice(0, MAX_MEMBERS)
      .map((member) => ({
        id: member.id,
        groupId: member.group_id,
        name: member.stage_name,
        // Choisie à la main : le robot Images n'y touche plus.
        detail:
          member.groups.name +
          (isChosenByHand(member.photo_source_key) ? ' · photo choisie par toi' : '') +
          (member.photo_source_key?.startsWith(COMMONS_KEY) ? ' · photo Wikimedia' : ''),
        photo: member.photo_url,
      })),
    events: unique([...(byTitle.data ?? []), ...(groupEvents.data ?? [])])
      .sort((a, b) => b.start_at.localeCompare(a.start_at))
      .slice(0, MAX_EVENTS)
      .map(({ groups: group, ...event }) => ({ ...event, group: group.name })),
  }
}

function unique<T extends { id: string }>(rows: readonly T[]): T[] {
  return [...new Map(rows.map((row) => [row.id, row])).values()]
}
