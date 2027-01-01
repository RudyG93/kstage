import { NextResponse } from 'next/server'
import { byRelease } from '@/lib/events/grouping'
import { extractYouTubeId } from '@/lib/events/youtube-id'
import { searchAll } from '@/lib/search/queries'

/**
 * La recherche du haut de page, à chaque frappe. Les groupes n'y sont pas : le navigateur
 * les a déjà tous (`/api/search/groups`) et répond sans attendre.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get('q')?.trim() ?? ''
  if (q.length < 2) return NextResponse.json({ members: [], mvs: [], events: [] })

  const limits = { groups: 0, members: 3, releases: 3, mvs: 3, events: 3 }
  const { members, mvs, releases, events } = await searchAll(q, limits)
  return NextResponse.json(
    {
      members,
      mvs: mvs.map(({ slug, title, groups, source_url }) => ({
        slug,
        title,
        group: groups.name,
        videoId: extractYouTubeId(source_url),
      })),
      // Une chanson à plusieurs est rangée chez chacun : une ligne suffit.
      events: [...byRelease(releases).map(([release]) => release), ...events],
    },
    { headers: { 'Cache-Control': 'public, max-age=60' } },
  )
}
