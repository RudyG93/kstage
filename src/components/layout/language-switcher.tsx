import { setLocale } from '@/lib/i18n/actions'
import { LOCALES, LOCALE_NAMES } from '@/lib/i18n/config'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

/** Un vrai formulaire : il marche avant même que la page ait chargé son script. */
export function LanguageSwitcher() {
  const t = useT()
  return (
    <form action={setLocale} role="group" aria-label={t('Language')} className="flex gap-1">
      {LOCALES.map((locale) => (
        <button
          key={locale}
          name="locale"
          value={locale}
          lang={locale}
          aria-pressed={locale === t.locale}
          className={cn(
            'focus-visible:ring-ring/50 min-h-9 cursor-pointer rounded-md px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2',
            locale === t.locale ? 'bg-secondary text-foreground' : 'hover:text-foreground',
          )}
        >
          {LOCALE_NAMES[locale]}
        </button>
      ))}
    </form>
  )
}
