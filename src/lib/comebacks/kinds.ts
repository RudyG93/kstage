import { KIND_LABELS } from '@/lib/discs/kinds'
import { isDebut } from '@/lib/events/hero'
import type { Translate } from '@/lib/i18n/translate'
import type { ComebackStory, Release } from './queries'

/** À côté du titre d'une sortie : « Débuts · EP ». */
export const releaseKinds = (release: Release, story: ComebackStory, t: Translate): string[] => [
  ...(isDebut(release.start_at, release.groups.debut_date) ? [t('Debut')] : []),
  ...(story.notes ? [t(KIND_LABELS[story.notes.kind])] : []),
]
