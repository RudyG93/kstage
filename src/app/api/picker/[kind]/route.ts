import { NextResponse } from 'next/server'
import type { PickerItem } from '@/components/profile/profile-picker'
import { getGroupsCached } from '@/lib/groups/queries'
import { getAllMembers } from '@/lib/members/queries'

const LISTS: Record<string, () => Promise<PickerItem[]>> = {
  members: async () =>
    (await getAllMembers()).map((m) => ({
      id: m.id,
      name: m.stage_name,
      avatar: m.photo_url,
      subtitle: m.groups?.name,
    })),
  groups: async () =>
    (await getGroupsCached()).map((g) => ({ id: g.id, name: g.name, avatar: g.image_url })),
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
