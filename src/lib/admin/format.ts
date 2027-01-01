import { translatorFor } from '@/lib/i18n/dictionaries'
import { dateFormat, numberFormat } from '@/lib/i18n/formats'

/** L'administration est en français, quelle que soit la langue du navigateur. */
export const adminT = translatorFor('fr')

export const adminDate = (iso: string) =>
  dateFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso))

export const adminNumber = (n: number) => numberFormat('fr-FR').format(n)
