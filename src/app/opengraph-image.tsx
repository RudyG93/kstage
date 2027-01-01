import { shareCard, SHARE_SIZE, SHARE_TYPE } from '@/lib/share-card'

export const alt = 'KStage — your k-pop calendar'
export const size = SHARE_SIZE
export const contentType = SHARE_TYPE

export default function OpengraphImage() {
  return shareCard({
    kicker: 'Releases · Music shows · Concerts · Birthdays',
    title: 'Never miss a comeback again.',
    line: 'Follow your groups. Their dates join your calendar.',
  })
}
