import { NextResponse } from 'next/server'
import { getCalendarMonthEvents } from '@/lib/events/calendar-month'
import { parseMonthKey } from '@/lib/events/month'
import { isValidTimeZone } from '@/lib/profiles/timezone'

// Payload d'un mois calendrier pour la navigation client (2026-07-18 —
// demande explicite : plus de changement de mois par navigation URL). Données
// 100 % publiques (events + anniversaires + slots) → cacheable CDN.
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const wanted = parseMonthKey(searchParams.get('month'))
  if (!wanted) return NextResponse.json({ error: 'month=YYYY-MM requis' }, { status: 400 })
  // La fenêtre du mois dépend du fuseau qui dessine la grille : il fait donc
  // partie de la clé de cache CDN, sinon un viewer sert la version d'un autre.
  const tz = searchParams.get('tz')
  const timeZone = isValidTimeZone(tz) ? tz : 'Asia/Seoul'
  const events = await getCalendarMonthEvents(wanted.year, wanted.month, timeZone)
  return NextResponse.json(
    { events },
    { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } },
  )
}
