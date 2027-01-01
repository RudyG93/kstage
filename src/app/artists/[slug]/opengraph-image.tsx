import { createPublicClient } from '@/lib/supabase/public'
import { readCredit } from '@/lib/images/portraits'
import {
  artistPhoto,
  career,
  nextComeback,
  shareCard,
  SHARE_SIZE,
  SHARE_TYPE,
} from '@/lib/share-card'

export const alt = 'Artist profile on KStage'
export const size = SHARE_SIZE
export const contentType = SHARE_TYPE

/** `openGraph` sans `images` coupe l'héritage de l'image du site : chaque page a la sienne. */
export default async function OpengraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { data: member } = await createPublicClient()
    .from('members')
    .select(
      'stage_name, position, photo_url, photo_credit, groups!inner(id, name, is_solo, agency, debut_date, image_url, members(photo_url, photo_credit))',
    )
    .eq('slug', slug)
    .maybeSingle()
  if (!member) return shareCard({ kicker: 'K-pop', title: 'KStage' })

  const { groups: group } = member
  const next = group.is_solo ? await nextComeback(group) : null
  const own = member.photo_url && {
    url: member.photo_url,
    credit: readCredit(member.photo_credit),
  }
  return shareCard({
    kicker: next ? `Next comeback · ${next.day}` : group.is_solo ? 'Soloist' : group.name,
    title: member.stage_name,
    line: next?.title ?? (group.is_solo ? career(group) : member.position),
    photos: [...(own ? [own] : []), ...(group.is_solo ? artistPhoto(group) : [])],
  })
}
