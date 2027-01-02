'use client'

import Link from '@/components/ui/link'
import { usePathname } from 'next/navigation'
import { CalendarIcon, Disc3Icon, HouseIcon, SearchIcon, UsersIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'
import { useBrowsing } from './use-browsing'

// `prefetch` : la page ENTIÈRE se charge d'avance (par défaut, Next ne charge que
// son squelette). Réservé à ces quelques onglets, les plus utilisés, et à qui parcourt le site.
// 5 entrées, Search central en FAB sur mobile.
const ITEMS = [
  { href: '/', label: 'Home', Icon: HouseIcon, fab: false },
  { href: '/calendar', label: 'Calendar', Icon: CalendarIcon, fab: false },
  { href: '/search', label: 'Search', Icon: SearchIcon, fab: true },
  { href: '/mvs', label: 'Drops', Icon: Disc3Icon, fab: false },
  { href: '/groups', label: 'Groups', Icon: UsersIcon, fab: false },
] as const

// Desktop : la barre de recherche est déjà dans le header, « Search » y faisait
// doublon. Sa place va aux music shows et aux concerts.
const HEADER_ITEMS = [
  ...ITEMS.filter((item) => !item.fab),
  // `wide` : à partir de 1024 px. Sur tablette, six entrées écrasaient la recherche.
  { href: '/shows', label: 'Shows', wide: true },
  { href: '/concerts', label: 'Concerts', wide: true },
] as const

function isActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/'
  return pathname === href || pathname.startsWith(`${href}/`)
}

// Deux rendus séparés : les pills desktop vivent dans le header, la barre mobile
// est rendue HORS du header.
export function SiteNav({ variant }: { variant: 'header' | 'bottom' }) {
  const t = useT()
  const pathname = usePathname()
  const browsing = useBrowsing()

  if (variant === 'header') {
    return (
      <nav aria-label={t('Primary')} className="hidden items-center gap-1 md:flex">
        {HEADER_ITEMS.map((item) => {
          const { href, label } = item
          const active = isActive(pathname, href)
          return (
            <Link
              key={href}
              href={href}
              prefetch={browsing}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'rounded-lg px-3 py-2 text-[13px] font-medium transition-colors',
                'wide' in item && 'hidden lg:block',
                active
                  ? 'bg-accent text-accent-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t(label)}
            </Link>
          )
        })}
      </nav>
    )
  }

  return (
    <nav
      aria-label={t('Primary')}
      className="bg-card fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {ITEMS.map(({ href, label, Icon, fab }) => {
        const active = isActive(pathname, href)
        if (fab) {
          return (
            <div key={href} className="flex flex-1 items-start justify-center">
              {/* FAB : carré 46px surélevé de 14px. */}
              <Link
                href={href}
                prefetch={browsing}
                aria-label={t(label)}
                aria-current={active ? 'page' : undefined}
                className="bg-primary text-primary-foreground flex size-[46px] -translate-y-[14px] items-center justify-center rounded-2xl transition-opacity hover:opacity-90"
              >
                <SearchIcon className="size-5" />
              </Link>
            </div>
          )
        }
        return (
          <Link
            key={href}
            href={href}
            prefetch={browsing}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex flex-1 flex-col items-center gap-1 pt-2.5 pb-2 transition-colors',
              active ? 'text-primary' : 'text-faint hover:text-foreground',
            )}
          >
            <Icon className="size-5" />
            <span className="text-[11px] font-medium">{t(label)}</span>
          </Link>
        )
      })}
    </nav>
  )
}
