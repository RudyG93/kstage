import { createPublicClient } from '@/lib/supabase/public'
import { formatKst, isOut, isTimeTBA, kstTime24h } from '@/lib/events/date'
import { artistOf } from '@/lib/events/listen'
import { displayEventTitle } from '@/lib/events/title'
import { artistPhoto, clipPhotos, shareCard, SHARE_SIZE, SHARE_TYPE } from '@/lib/share-card'

export const alt = 'K-pop comeback on KStage'
export const size = SHARE_SIZE
export const contentType = SHARE_TYPE

export default async function OpengraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { data: event } = await createPublicClient()
    .from('events')
    .select(
      'title, singers, type, status, start_at, source_url, teaser_url, groups!inner(name, artist_slug, image_url, members(photo_url, photo_credit))',
    )
    .eq('slug', slug)
    .eq('type', 'release')
    .eq('hidden', false)
    .maybeSingle()
  if (!event) return shareCard({ kicker: 'Comeback', title: 'KStage' })

  const day = formatKst(event.start_at, 'en', { month: 'short', day: 'numeric', year: 'numeric' })
  const isTimed = !isOut(event, 'Asia/Seoul') && !isTimeTBA(event)
  return shareCard({
    kicker: `Comeback · ${day}${isTimed ? `, ${kstTime24h(event.start_at)} KST` : ''}`,
    title: displayEventTitle(event.title, event.groups.name, null, 'release'),
    line: artistOf(event),
    photos: [...clipPhotos(event.teaser_url ?? event.source_url), ...artistPhoto(event.groups)],
  })
}
