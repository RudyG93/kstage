import { getRelease } from '@/lib/comebacks/queries'
import { getT } from '@/lib/i18n/server'
import { buildCalendarFeed } from '@/lib/ical/feed'
import { SITE_URL } from '@/lib/site'

/** Une seule date, pour qui n'a pas de compte : un iPhone propose tout de suite de l'ajouter. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [release, t] = await Promise.all([getRelease(slug), getT()])
  if (!release) return new Response('Not found', { status: 404 })
  const event = {
    ...release,
    groups: { ...release.groups, discreet: false },
    end_at: null,
    episode_number: null,
    stage_url: null,
  }
  return new Response(
    buildCalendarFeed({ events: [event], anniversaries: [], siteUrl: SITE_URL, t, name: 'KStage' }),
    {
      headers: {
        'content-type': 'text/calendar; charset=utf-8',
        'content-disposition': `inline; filename="${slug}.ics"`,
        // Le texte suit la langue du visiteur.
        'cache-control': 'private, no-store',
      },
    },
  )
}
