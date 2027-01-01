import { sharedCache } from '@/lib/cache'
import { createPublicClient } from '@/lib/supabase/public'
import { loadFans } from './popularity'

const getFanPairsCached = sharedCache(
  async (): Promise<[string, number][]> => [...(await loadFans(createPublicClient()))],
  ['youtube-fans-by-group'],
  { revalidate: 3600, tags: ['groups', 'members'] },
)

/** « Les plus connus d'abord » : accueil, recherche, page Groupes. */
export async function getYoutubeFans(): Promise<Map<string, number>> {
  return new Map(await getFanPairsCached())
}
