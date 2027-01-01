import type { Translate } from '@/lib/i18n/translate'

/** Le nom de son agence. « Independent » est le seul mot de ce champ qui se traduise. */
export const agencyLabel = (agency: string | null, t: Translate): string | null =>
  agency === 'Independent' ? t('No agency') : agency
