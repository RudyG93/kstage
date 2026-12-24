import { CheckIcon, LanguagesIcon } from 'lucide-react'
import { HeaderPopover } from '@/components/layout/header-popover'
import { setLocale } from '@/lib/i18n/actions'
import { LOCALES, LOCALE_NAMES } from '@/lib/i18n/config'
import { useT } from '#i18n'

/** Pas de drapeaux : une langue n'est pas un pays, et Windows ne les dessine pas. */
export function LanguageMenu() {
  const t = useT()
  const code = t.locale.toUpperCase()
  return (
    <HeaderPopover
      id="language-menu"
      label={`${t('Language')}: ${code}`}
      trigger={
        <>
          <LanguagesIcon className="size-[18px]" aria-hidden />
          {code}
        </>
      }
    >
      <form action={setLocale}>
        {LOCALES.map((locale) => (
          <button
            key={locale}
            type="submit"
            name="locale"
            value={locale}
            lang={locale}
            aria-current={locale === t.locale ? 'true' : undefined}
            className="hover:bg-hover focus-visible:bg-hover flex min-h-10 w-full cursor-pointer items-center justify-between gap-3 rounded-md px-3 text-left text-sm font-medium outline-none"
          >
            {LOCALE_NAMES[locale]}
            {locale === t.locale && <CheckIcon className="text-primary size-4" aria-hidden />}
          </button>
        ))}
      </form>
    </HeaderPopover>
  )
}
