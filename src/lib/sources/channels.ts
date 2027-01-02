import type { SupabaseClient } from '@supabase/supabase-js'
import { normalize } from '@/lib/scrapers/group-match'
import { fetchAllRows } from '@/lib/supabase/paginate'
import type { Database } from '@/types/database'
import type { Person } from './owners'

/** Toutes les chaînes YouTube que nos robots lisent, et pour qui. */
export const loadChannels = (supabase: SupabaseClient<Database>) =>
  fetchAllRows((from, to) =>
    supabase
      .from('sources')
      .select('id, group_id, channel_id, url, subscriber_count, last_deep_scan_at')
      .eq('type', 'youtube_api')
      .not('group_id', 'is', null)
      .order('id')
      .range(from, to),
  )

/** La même adresse, avec ou sans « www » et majuscules. */
export const plainUrl = (url: string) =>
  url
    .toLowerCase()
    .replace(/^https?:\/\/(?:www\.)?/, '')
    .replace(/\/+$/, '')

/** Cette adresse mène-t-elle à l'une de ces chaînes, écrite par son nom ou par son numéro ? */
export const leadsTo = (
  url: string,
  channels: readonly { url: string; channel_id: string | null }[],
): boolean =>
  channels.some(
    (channel) =>
      plainUrl(channel.url) === plainUrl(url) ||
      (channel.channel_id !== null && url.includes(channel.channel_id)),
  )

/** Un @ se change ou se perd ; le numéro d'une chaîne, jamais. */
export const channelUrl = (channelId: string) => `https://www.youtube.com/channel/${channelId}`

/** « @jennierubyjane » porte son nom. Pas « @loonatheworld », où Heejin a chanté avant ARTMS. */
export const bearsHisName = (url: string, name: string): boolean =>
  normalize(/@([^/?]+)/.exec(url)?.[1] ?? '').includes(normalize(name))

/** Qui est dans quel groupe. */
export const loadPeople = (supabase: SupabaseClient<Database>): Promise<Person[]> =>
  fetchAllRows<Person>((from, to) =>
    supabase.from('members').select('id, group_id, canonical_id').order('id').range(from, to),
  )
