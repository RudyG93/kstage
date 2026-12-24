import { translatorFor } from '@/lib/i18n/dictionaries'

/** L'administration est en français, quelle que soit la langue du navigateur. */
export const adminT = translatorFor('fr')

export const adminDate = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(iso),
  )

export const adminNumber = (n: number) => new Intl.NumberFormat('fr-FR').format(n)
