'use client'

import { usePathname } from 'next/navigation'
import { ActivityIcon, BarChart3Icon, ListTodoIcon, PencilIcon } from 'lucide-react'
import Link from '@/components/ui/link'
import { cn } from '@/lib/utils'

const TABS = [
  { href: '/admin', label: 'À faire', Icon: ListTodoIcon },
  { href: '/admin/content', label: 'Contenu', Icon: PencilIcon },
  { href: '/admin/robots', label: 'Robots', Icon: ActivityIcon },
  { href: '/admin/stats', label: 'Chiffres', Icon: BarChart3Icon },
] as const

export function AdminNav({ todo }: { todo: number }) {
  const pathname = usePathname()
  return (
    <nav aria-label="Administration" className="bg-secondary grid grid-cols-4 gap-1 rounded-xl p-1">
      {TABS.map(({ href, label, Icon }) => {
        const active = pathname === href
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'focus-visible:ring-ring/50 relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg text-xs font-semibold transition-colors outline-none focus-visible:ring-2 sm:flex-row sm:gap-2 sm:text-sm',
              active
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
            {href === '/admin' && todo > 0 && (
              <span className="bg-primary text-primary-foreground tabular absolute top-1 left-[calc(50%+0.5rem)] rounded-full px-1.5 text-[10px] leading-4 font-bold sm:static">
                {todo > 99 ? '99+' : todo}
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
