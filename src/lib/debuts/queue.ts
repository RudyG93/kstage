import { adminDate, adminNumber } from '@/lib/admin/format'
import { standsOut } from '@/lib/debuts/standing'
import type { DebutCandidatePayload } from '@/lib/scrapers/debuts/ingest'
import type { LineupAudience } from '@/lib/scrapers/debuts/lineup-audience'
import { SHOW_ID_BY_TITLE } from '@/lib/scrapers/music-shows/types'
import { createServiceClient } from '@/lib/supabase/service'

/** Une ligne des files « à ajouter ou à écarter » de l'administration. */
export interface QueueRow {
  id: string
  name: string
  /** Ce qui aide à décider : « 6 membres · NYH Entertainment ». */
  facts: string
  link?: string
}

const SHOW_TITLES = new Map(Object.entries(SHOW_ID_BY_TITLE).map(([title, id]) => [id, title]))

/** « [https://rbn.com RBN Music] (2026–present) » → « RBN Music ». */
const plainLabel = (label: string) =>
  label
    .replace(/\[https?:\S+ ([^\]]+)\]/g, '$1')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim()

const people = (n: number) => `${n} membre${n > 1 ? 's' : ''}`

/**
 * Une file coupée en deux. `first` : ceux qui comptent déjà (`standsOut`), les
 * seuls à réclamer une décision. `later` : les autres. Personne n'est écarté :
 * leur audience est relue, et ils passent devant dès qu'elle monte. L'écart
 * automatique, lui, a fait disparaître A2O LITE et H1-KEY sans que rien ne le dise.
 */
export interface SplitQueue {
  first: QueueRow[]
  later: QueueRow[]
}

interface Rated {
  row: QueueRow
  subs: number
  fans: number
  stands: boolean
}

/** Les plus suivis d'abord. Mille fans Deezer valent bien deux mille abonnés. */
const split = (rated: readonly Rated[]): SplitQueue => {
  const weight = ({ subs, fans }: Rated) => Math.max(subs, fans * 2)
  const sorted = [...rated].sort((a, b) => weight(b) - weight(a))
  return {
    first: sorted.filter(({ stands }) => stands).map(({ row }) => row),
    later: sorted.filter(({ stands }) => !stands).map(({ row }) => row),
  }
}

const audienceFacts = (subs: number, fans: number) => [
  subs > 0 && `${adminNumber(subs)} abonnés YouTube`,
  fans >= 500 && `${adminNumber(fans)} fans Deezer`,
]
const facts = (parts: readonly unknown[]) => parts.filter(Boolean).join(' · ')

/** Combien de lignes réclament une décision, dans les deux files. */
export async function countQueues(): Promise<number> {
  const [debuts, lineup] = await Promise.all([getDebutQueue(), getLineupQueue()])
  return debuts.first.length + lineup.first.length
}

/** Les groupes repérés sur Fandom, trop peu connus pour entrer tout seuls. */
export async function getDebutQueue(): Promise<SplitQueue> {
  const { data } = await createServiceClient()
    .from('debut_candidates')
    .select('id, page_title, payload, detected_at')
    .eq('status', 'pending')
    .order('detected_at', { ascending: false })
    .limit(1000)
  return split((data ?? []).map(rateDebut))
}

/** Pur : une ligne, son audience, et si elle mérite d'être montrée. */
export function rateDebut(row: {
  id: string
  page_title: string
  payload: unknown
  detected_at: string
}): Rated {
  // Une fiche écartée par le robot ne porte qu'une raison, sans nom ni membres.
  const payload = (row.payload ?? {}) as Partial<DebutCandidatePayload>
  const subsBefore = payload.ytVerified?.subs ?? 0
  const subs = payload.audience?.subs ?? subsBefore
  const fans = payload.deezerFans ?? 0
  const growth = subsBefore > 0 ? Math.round((subs / subsBefore - 1) * 100) : 0
  return {
    subs,
    fans,
    stands: standsOut({ subs, fans, subsBefore, debutDate: payload.debutDate }),
    row: {
      id: row.id,
      name: payload.name ?? row.page_title,
      facts: facts([
        ...audienceFacts(subs, fans),
        growth >= 20 && `+${growth} % depuis le ${adminDate(row.detected_at)}`,
        payload.debutDate && `débuts le ${adminDate(payload.debutDate)}`,
        payload.members?.length && people(payload.members.length),
        payload.label && plainLabel(payload.label),
      ]),
      link: payload.fandomUrl,
    },
  }
}

interface LineupRow {
  name_norm: string
  display_name: string
  shows: string[]
  last_seen: string
  audience: unknown
}

export function rateLineup(row: LineupRow): Rated {
  const audience = row.audience as LineupAudience | null
  const subs = audience?.subs ?? 0
  const fans = audience?.fans ?? 0
  return {
    subs,
    fans,
    // Pas encore lu par le robot : on le montre, plutôt que de le cacher à tort.
    stands: !audience || standsOut({ subs, fans }),
    row: {
      id: row.name_norm,
      name: row.display_name,
      facts: facts([
        ...audienceFacts(subs, fans),
        audience?.onSite && `peut-être ${audience.onSite}, déjà sur KStage`,
        row.shows.map((id) => SHOW_TITLES.get(id) ?? id).join(', '),
        `vu le ${adminDate(row.last_seen)}`,
        audience && !audience.fandomUrl && 'sans fiche Fandom',
      ]),
      link: audience?.fandomUrl ?? undefined,
    },
  }
}

const lineupRows = async (status: 'pending' | 'ignored', since?: string) => {
  let query = createServiceClient()
    .from('lineup_unmatched')
    .select('name_norm, display_name, shows, last_seen, audience')
    .eq('status', status)
  if (since) query = query.gte('last_seen', since)
  const { data } = await query.order('last_seen', { ascending: false }).limit(1000)
  return (data ?? []).map(rateLineup)
}

/** Les artistes lus dans les programmes d'émissions et absents du site. */
export async function getLineupQueue(): Promise<SplitQueue> {
  return split(await lineupRows('pending'))
}

const RECENT_DAYS = 30

/** Ceux qu'on a écartés, et qui passent encore à la télé. */
export async function getIgnoredLineup(): Promise<QueueRow[]> {
  const since = new Date(Date.now() - RECENT_DAYS * 86_400_000).toISOString()
  return (await lineupRows('ignored', since)).map(({ row }) => row)
}

/** Ajoutés mais invisibles : un groupe n'est publié qu'avec une image (0079). */
export async function getUnpicturedGroups(): Promise<{ id: string; name: string }[]> {
  const { data } = await createServiceClient()
    .from('groups')
    .select('id, name')
    .is('image_url', null)
    .order('created_at', { ascending: false })
  return data ?? []
}
