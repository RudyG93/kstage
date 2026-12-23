'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import type { Country } from '@/lib/events/concerts'
import { useT } from '#i18n'

/** Liste native : 30 pays, le sélecteur du téléphone fait mieux que nous. */
export function CountrySelect({
  countries,
  current,
}: {
  countries: readonly Country[]
  current: string | null
}) {
  const t = useT()
  const router = useRouter()
  return (
    <select
      aria-label={t('Country')}
      value={current ?? ''}
      onChange={(e) =>
        router.push((e.target.value ? `/concerts/${e.target.value}` : '/concerts') as Route)
      }
      className="bg-card border-input focus-visible:ring-ring/50 h-11 w-full rounded-md border px-3 text-base outline-none focus-visible:ring-2 sm:w-64 sm:text-sm"
    >
      <option value="">{t('All countries')}</option>
      {countries.map((c) => (
        <option key={c.slug} value={c.slug}>
          {c.name} ({c.count})
        </option>
      ))}
    </select>
  )
}
