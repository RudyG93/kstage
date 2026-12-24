import { MapPinIcon, MenuIcon, SparklesIcon, TvIcon } from 'lucide-react'
import { FeedbackDialog } from '@/components/feedback/feedback-dialog'
import { HeaderPopover } from '@/components/layout/header-popover'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import Link from '@/components/ui/link'
import { useT } from '#i18n'

const LINKS = [
  { href: '/shows', label: 'Music shows', Icon: TvIcon },
  { href: '/concerts', label: 'Concerts', Icon: MapPinIcon },
  { href: '/comebacks', label: 'Comebacks', Icon: SparklesIcon },
] as const

/** Téléphone et tablette : ce qui ne tient pas dans la barre du bas. */
export function MoreMenu() {
  const t = useT()
  return (
    <HeaderPopover
      id="more-menu"
      label={t('Menu')}
      trigger={<MenuIcon className="size-5" aria-hidden />}
      triggerClassName="lg:hidden"
    >
      <nav aria-label={t('Menu')}>
        {LINKS.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            className="hover:bg-hover focus-visible:bg-hover flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium outline-none"
          >
            <Icon className="text-muted-foreground size-4" aria-hidden />
            {t(label)}
          </Link>
        ))}
      </nav>
      <FeedbackDialog className="text-foreground hover:bg-hover flex min-h-11 w-full gap-3 rounded-md px-3 text-sm font-medium [&>svg]:size-4" />
      <div className="mt-1 flex min-h-11 items-center justify-between gap-6 border-t px-3 pt-1 text-sm font-medium md:hidden">
        {t('Theme')}
        <ThemeToggle />
      </div>
    </HeaderPopover>
  )
}
