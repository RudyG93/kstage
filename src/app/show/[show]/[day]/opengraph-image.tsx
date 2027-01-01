import { createPublicClient } from '@/lib/supabase/public'
import { SHOW_DESCRIPTORS } from '@/lib/scrapers/music-shows/types'
import { formatKst, kstDayBounds } from '@/lib/events/date'
import { artistPhoto, shareCard, SHARE_SIZE, SHARE_TYPE } from '@/lib/share-card'

export const alt = 'Music show episode on KStage'
export const size = SHARE_SIZE
export const contentType = SHARE_TYPE

const ARTIST = 'name, image_url, members(photo_url, photo_credit)' as const

export default async function OpengraphImage({
  params,
}: {
  params: Promise<{ show: string; day: string }>
}) {
  const { show, day } = await params
  const title = SHOW_DESCRIPTORS.find((s) => s.id === show)?.displayName
  const supabase = createPublicClient()
  const { data: episode } =
    title && /^\d{4}-\d{2}-\d{2}$/.test(day)
      ? await supabase
          .from('show_episodes')
          .select(`episode_number, start_at, winner_name, winner_song, groups(${ARTIST})`)
          .eq('show_title', title)
          .eq('kst_day', day)
          .maybeSingle()
      : { data: null }
  if (!title || !episode) return shareCard({ kicker: 'Music show', title: title ?? 'KStage' })

  const { from, to } = kstDayBounds(episode.start_at)
  const { data: stages } = await supabase
    .from('events')
    .select(`groups!inner(${ARTIST})`)
    .eq('type', 'music_show')
    .eq('title', title)
    .eq('hidden', false)
    .gte('start_at', from)
    .lt('start_at', to)
    .order('start_at', { ascending: true })
    .limit(8)
  const lineup = (stages ?? []).map(({ groups }) => groups)
  const winner = episode.groups?.name ?? episode.winner_name
  const date = formatKst(episode.start_at, 'en', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
  return shareCard({
    kicker: `Music show · ${date}`,
    title: episode.episode_number ? `${title} #${episode.episode_number}` : title,
    line: winner
      ? `Winner: ${[winner, episode.winner_song].filter(Boolean).join(' — ')}`
      : lineup.map(({ name }) => name).join(' · ') || 'Lineup, winner and stages',
    photos: [episode.groups, ...lineup.slice(0, 3)].flatMap((artist) =>
      artist ? artistPhoto(artist) : [],
    ),
  })
}
