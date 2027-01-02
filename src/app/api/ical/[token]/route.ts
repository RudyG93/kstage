import { NextResponse } from 'next/server'
import { fetchActiveMembersWithBirthday, generateAnniversaries } from '@/lib/events/anniversaries'
import { kstDayKey } from '@/lib/events/date'
import { isMainOrNonMv } from '@/lib/events/queries'
import { buildCalendarFeed } from '@/lib/ical/feed'
import { SITE_URL } from '@/lib/site'
import { loadSoloists, withSoloists } from '@/lib/follows/soloists'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { createServiceClient } from '@/lib/supabase/service'
import { isInCountryOf } from '@/lib/i18n/country'
import { translatorFor } from '@/lib/i18n/dictionaries'
import { readersOf } from '@/lib/notifications/readers'

// Feed iCal perso par token-capability. Public par design : le token
// uuid (122 bits) EST l'authentification — guard de forme + 404 uniforme
// (ne jamais confirmer l'existence d'un token). Pas de rate-limit V1 : les
// polls sont de l'ordre de 1-2×/jour par abonné (Google), token non énumérable.
//
// PAS de cache partagé. Le `s-maxage=3600, stale-while-revalidate=86400`
// d'origine avait deux effets qu'aucune économie ne justifie :
//   - « Reset URL » ne révoquait rien : le CDN continuait de servir le
//     calendrier privé de l'user sur l'ANCIENNE URL pendant 1 h à 24 h ;
//   - une lecture DB en échec se figeait dans le CDN pour la même durée.
// Le volume est nul (1 feed en base au 2026-08-23) : la donnée est privée,
// elle ne se met pas sur une étagère partagée.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const DAY_MS = 24 * 60 * 60 * 1000

const notFound = () => new NextResponse('Not found', { status: 404 })

// Un feed VIDE efface les entrées KStage du calendrier de l'abonné. Sur une
// lecture en échec on refuse de répondre : le client garde sa dernière
// synchronisation réussie et retentera.
const unavailable = () =>
  new NextResponse('Temporarily unavailable', {
    status: 503,
    headers: { 'Cache-Control': 'no-store' },
  })

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  // Suffixe `.ics` accepté : meilleure compat Outlook/clients stricts.
  const token = (await params).token.replace(/\.ics$/i, '').toLowerCase()
  if (!UUID_RE.test(token)) return notFound()

  const supabase = createServiceClient()

  const { data: feed, error: feedErr } = await supabase
    .from('calendar_feeds')
    .select('user_id')
    .eq('token', token)
    .maybeSingle()
  if (feedErr) return unavailable()
  if (!feed) return notFound()

  // Service role = bypass RLS → filtres user_id EXPLICITES partout.
  const [{ data: follows, error: followsErr }, { data: settings }] = await Promise.all([
    supabase.from('user_follows').select('group_id').eq('user_id', feed.user_id),
    supabase
      .from('account_settings')
      .select('user_id, time_zone, device_time_zone, locale')
      .eq('user_id', feed.user_id),
  ])
  // Sans ce garde, une lecture en échec devient « 0 follow » donc un
  // calendrier vide, indiscernable d'un compte qui ne suit personne.
  if (followsErr) return unavailable()
  const groupIds = (follows ?? []).map((f) => f.group_id)
  const { timeZones, locales } = readersOf(settings ?? [])
  const soloists = await loadSoloists(supabase).catch(() => null)
  if (!soloists) return unavailable()

  let events: Parameters<typeof buildCalendarFeed>[0]['events'] = []
  let anniversaries: Parameters<typeof buildCalendarFeed>[0]['anniversaries'] = []

  if (groupIds.length > 0) {
    const since = new Date(Date.now() - 7 * DAY_MS).toISOString()
    const [theirs, groupsRes, members] = await Promise.all([
      fetchAllRows((from, to) =>
        supabase
          .from('events')
          .select(
            'id, group_id, slug, title, singers, type, start_at, end_at, venue, city, country, status, episode_number, source_url, stage_url, teaser_url, apple_music_id, apple_music_world_id, created_at, groups!inner(slug, artist_slug, name, color_hex, image_url, image_landscape, banner_url, debut_date, discreet)',
          )
          .in('group_id', [...withSoloists(groupIds, soloists)])
          .gte('start_at', since)
          .neq('status', 'cancelled')
          .or(isMainOrNonMv)
          .eq('hidden', false)
          .order('start_at', { ascending: true })
          .order('id')
          .range(from, to),
      ).catch(() => null),
      supabase
        .from('groups')
        .select(
          'id, slug, artist_slug, name, color_hex, image_url, image_landscape, banner_url, debut_date, disbanded_on, is_solo',
        )
        .in('id', groupIds),
      fetchActiveMembersWithBirthday(supabase, groupIds),
    ])

    if (!theirs || groupsRes.error) return unavailable()
    // D'une tournée mondiale, seulement les dates de son pays : les autres rempliraient l'agenda.
    const home = timeZones.get(feed.user_id)
    events = theirs.filter(
      ({ type, country }) => type !== 'concert' || isInCountryOf(home, country),
    )
    anniversaries = generateAnniversaries(groupsRes.data ?? [], members, {
      todayKey: kstDayKey(new Date().toISOString()),
      days: 90,
    })
  }

  // Follows vides → VCALENDAR vide VALIDE (pas 404 : le feed existe).
  const ics = buildCalendarFeed({
    events,
    anniversaries,
    siteUrl: SITE_URL,
    t: translatorFor(locales.get(feed.user_id)),
  })

  return new NextResponse(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="kstage.ics"',
      // Privé + révocable : ni CDN, ni cache navigateur partagé.
      'Cache-Control': 'private, no-store',
    },
  })
}
