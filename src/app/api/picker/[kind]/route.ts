import { NextResponse } from 'next/server'
import type { PickerItem } from '@/components/profile/profile-picker'
import { getBiasChoices } from '@/lib/members/queries'
import { allGroupsForClient } from '@/lib/search/queries'

const LISTS: Record<string, () => Promise<PickerItem[]>> = {
  members: getBiasChoices,
  groups: async () =>
    (await allGroupsForClient()).map(({ id, name, image, aliases }) => ({
      id,
      name,
      avatar: image,
      aliases,
    })),
}

/**
 * Listes des sélecteurs du profil (1 500 membres, 349 groupes), demandées à
 * l'ouverture : la page du profil les attendait toutes les deux avant de
 * s'afficher. Données publiques, identiques pour tous.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ kind: string }> }) {
  const load = LISTS[(await params).kind]
  if (!load) return NextResponse.json({ error: 'not found' }, { status: 404 })
  return NextResponse.json(await load(), {
    headers: { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' },
  })
}
