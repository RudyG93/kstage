import type { ServiceClient } from '@/lib/supabase/service'
import { normalize } from '@/lib/scrapers/group-match'
import { channelOwners } from '@/lib/sources/owners'
import { loadChannels, loadPeople } from '@/lib/sources/channels'
import { findOnFandom, type FandomInfobox } from './fandom'
import { deezerFans, verifyYouTubeHandle } from './ingest'
import { fetchAllRows } from '@/lib/supabase/paginate'

/** Ce que le robot a trouvé sur un artiste vu à la télé et absent du site. */
export interface LineupAudience {
  /** Son nom sur Fandom ; null : aucune page à ce nom. */
  name: string | null
  fandomUrl: string | null
  subs: number
  fans: number
  readAt: string
  /** Un soliste du site porte ce nom : à vérifier, les homonymes sont nombreux. */
  onSite?: string
}

const PER_RUN = 40
/** Six requêtes Fandom au pire par nom ; le cron s'arrête à 300 secondes. */
const BUDGET_MS = 120_000
const REREAD_DAYS = 14

/**
 * Lit l'audience de ceux qui attendent, jamais lus d'abord.
 *
 * Un GROUPE déjà sur le site sous son nom latin se reconnaît au passage : son nom
 * coréen rejoint ses alias, et la ligne se ferme. « 베이비돈크라이 » attendait
 * d'être trié alors que Baby DONT Cry est là depuis des mois, et ses passages
 * écrits ainsi étaient perdus. Un SOLISTE a trop d'homonymes pour qu'un nom
 * suffise : c'est sa chaîne YouTube qui le désigne (« Mark Lee » est Mark, de NCT).
 */
export async function rateLineupArtists(
  supabase: ServiceClient,
  youtubeKey: string,
): Promise<{ read: string[]; recognized: string[]; errors: string[] }> {
  const result = { read: [] as string[], recognized: [] as string[], errors: [] as string[] }
  const [{ data: rows }, groups, channels, people] = await Promise.all([
    supabase
      .from('lineup_unmatched')
      .select('name_norm, display_name, audience')
      .eq('status', 'pending')
      .order('last_seen', { ascending: false })
      .limit(500),
    fetchAllRows((from, to) =>
      supabase
        .from('groups')
        .select('id, name, is_solo, name_aliases')
        .is('part_of', null)
        .order('id')
        .range(from, to),
    ),
    loadChannels(supabase),
    loadPeople(supabase),
  ])
  const channelOwner = channelOwners(channels, people)
  const ownerOf = (channelId: string, kind: FandomInfobox['kind']) => {
    const id = channelOwner({ group_id: null, channel_id: channelId })
    const owner = groups.find((g) => g.id === id)
    // La fiche d'un membre donne souvent la chaîne de son groupe : Xiaojun n'est pas WayV.
    return owner?.is_solo === (kind === 'artist') ? owner : undefined
  }
  const due = Date.now() - REREAD_DAYS * 86_400_000
  const readAt = (audience: unknown) =>
    Date.parse((audience as LineupAudience | null)?.readAt ?? '') || 0
  const batch = (rows ?? [])
    .filter((row) => readAt(row.audience) < due)
    .sort((a, b) => readAt(a.audience) - readAt(b.audience))
    .slice(0, PER_RUN)

  const deadline = Date.now() + BUDGET_MS
  for (const { name_norm, display_name } of batch) {
    if (Date.now() > deadline) break
    try {
      const page = await findOnFandom(display_name)
      const channel =
        page?.youtubeHandle && (await verifyYouTubeHandle(page.youtubeHandle, youtubeKey))
      const namesake = page && groups?.find((g) => normalize(g.name) === normalize(page.name))
      const known =
        (channel && ownerOf(channel.channelId, page.kind)) ||
        (namesake?.is_solo ? undefined : namesake)
      if (known) {
        await supabase
          .from('groups')
          .update({ name_aliases: [...new Set([...(known.name_aliases ?? []), display_name])] })
          .eq('id', known.id)
        await supabase
          .from('lineup_unmatched')
          .update({ status: 'created' })
          .eq('name_norm', name_norm)
        result.recognized.push(`${display_name} = ${known.name}`)
        continue
      }
      const audience: LineupAudience = {
        name: page?.name ?? null,
        fandomUrl: page
          ? `https://kpop.fandom.com/wiki/${encodeURIComponent(page.name.replace(/ /g, '_'))}`
          : null,
        subs: channel ? channel.subs : 0,
        // Sans page Fandom, un homonyme étranger ferait illusion (« Lacuna », « neu »).
        fans: page ? await deezerFans(page.name) : 0,
        readAt: new Date().toISOString(),
        ...(namesake ? { onSite: namesake.name } : {}),
      }
      await supabase
        .from('lineup_unmatched')
        .update({ audience: { ...audience } })
        .eq('name_norm', name_norm)
      result.read.push(display_name)
    } catch (e) {
      result.errors.push(`${display_name}: ${String(e)}`)
      if (String(e).includes('403')) break
    }
  }
  return result
}
