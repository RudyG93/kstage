import { createPublicClient } from '@/lib/supabase/public'
import {
  artistPhoto,
  career,
  nextComeback,
  shareCard,
  SHARE_SIZE,
  SHARE_TYPE,
} from '@/lib/share-card'

export const alt = 'Group profile on KStage'
export const size = SHARE_SIZE
export const contentType = SHARE_TYPE

export default async function OpengraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { data: group } = await createPublicClient()
    .from('groups')
    .select('id, name, is_solo, agency, debut_date, image_url, members(photo_url, photo_credit)')
    .eq('slug', slug)
    .maybeSingle()
  if (!group) return shareCard({ kicker: 'K-pop', title: 'KStage' })

  const next = await nextComeback(group)
  return shareCard({
    kicker: next ? `Next comeback · ${next.day}` : group.is_solo ? 'Soloist' : 'K-pop group',
    title: group.name,
    line: next?.title ?? career(group),
    photos: artistPhoto(group),
  })
}
