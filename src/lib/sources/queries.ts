import { unstable_cache } from 'next/cache'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { createPublicClient } from '@/lib/supabase/public'
import { fansByGroup, type ChannelRow } from './popularity'

const getFanPairsCached = unstable_cache(
  async (): Promise<[string, number][]> => {
    const supabase = createPublicClient()
    const rows = await fetchAllRows<ChannelRow>((from, to) =>
      supabase
        .from('sources')
        .select('group_id, channel_id, url, subscriber_count')
        .not('subscriber_count', 'is', null)
        .not('group_id', 'is', null)
        .order('id')
        .range(from, to),
    )
    return [...fansByGroup(rows)]
  },
  ['youtube-fans-by-group'],
  { revalidate: 3600, tags: ['groups'] },
)

/** « Les plus connus d'abord » : accueil, recherche, page Groupes. */
export async function getYoutubeFans(): Promise<Map<string, number>> {
  return new Map(await getFanPairsCached())
}
