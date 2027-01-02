import { createPublicClient } from '@/lib/supabase/public'
import { formatKst } from '@/lib/events/date'
import { artistOf } from '@/lib/events/listen'
import { displaySongTitle } from '@/lib/events/title'
import { createTranslate } from '@/lib/i18n/translate'
import { videoLabel } from '@/lib/scrapers/song-key'
import { clipPhotos, shareCard, SHARE_SIZE, SHARE_TYPE } from '@/lib/share-card'

export const alt = 'Music video on KStage'
export const size = SHARE_SIZE
export const contentType = SHARE_TYPE

export default async function OpengraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { data: event } = await createPublicClient()
    .from('events')
    .select('title, singers, type, mv_kind, start_at, source_url, groups!inner(name, artist_slug)')
    .eq('slug', slug)
    .eq('hidden', false)
    .maybeSingle()
  if (!event) return shareCard({ kicker: 'Music video', title: 'KStage' })

  const day = formatKst(event.start_at, 'en', { month: 'short', day: 'numeric', year: 'numeric' })
  return shareCard({
    kicker: `${event.mv_kind === 'main' ? 'Music video' : videoLabel(event, createTranslate('en', null))} · ${day}`,
    title: displaySongTitle(event.title, event.groups.name),
    line: artistOf(event),
    photos: clipPhotos(event.source_url),
  })
}
