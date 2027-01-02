// Un disque n'a pas le même numéro partout chez Apple Music, et un numéro d'ailleurs mène
// à une page morte. Mesuré le 27/12/2026 sur 198 disques, d'un pays à l'autre : quatre
// familles. L'Europe et l'Amérique suivent les États-Unis (0 à 1 page morte) ; Taïwan et
// Hong Kong, la Corée (10, contre 61 avec le numéro américain) ; l'Asie du Sud-Est,
// l'Indonésie (0, contre 31).

export const STORES = ['us', 'jp', 'kr', 'id'] as const
export type Store = (typeof STORES)[number]

/** Le numéro du disque dans chaque famille de boutiques. */
export type Numbers = Partial<Record<Store, number | null>>

const FAMILY: Record<string, Store> = {
  JP: 'jp',
  ...Object.fromEntries(['KR', 'TW', 'HK', 'MO'].map((country) => [country, 'kr'])),
  ...Object.fromEntries(
    ['ID', 'MY', 'PH', 'SG', 'VN', 'TH', 'KH', 'LA', 'MM', 'BN'].map((country) => [country, 'id']),
  ),
}

/** La page du disque dans la boutique du visiteur, sinon dans une où il existe vraiment. */
export function appleAlbumOf(
  numbers: Numbers,
  country: string | null,
): { url: string; embedUrl: string } | null {
  const home = FAMILY[country ?? ''] ?? 'us'
  const store = [home, ...STORES].find((s) => numbers[s])
  if (!store) return null
  const isNeighbour = store === home && country?.toLowerCase() !== store
  return {
    // Même famille, autre pays : Apple ouvre lui-même la boutique du visiteur.
    url: isNeighbour
      ? `https://geo.music.apple.com/album/${numbers[store]}`
      : `https://music.apple.com/${store}/album/${numbers[store]}`,
    embedUrl: `https://embed.music.apple.com/${store}/album/${numbers[store]}?theme=auto`,
  }
}

/**
 * La page d'un artiste, dans la boutique du visiteur : son numéro est le même partout. 47 liens
 * ouvraient la boutique coréenne, en coréen, à tout le monde (2027-01-02).
 */
export function appleArtistUrl(link: string): string {
  const id = /\/artist\/(?:[^/]+\/)?(\d+)/.exec(link)?.[1]
  return id ? `https://geo.music.apple.com/artist/${id}` : link
}
