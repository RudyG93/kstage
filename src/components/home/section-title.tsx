import type { Route } from 'next'
import Link from '@/components/ui/link'

/** Titre de section de l'accueil : gros, sans boîte autour. */
export function SectionTitle({
  title,
  action,
}: {
  title: string
  action?: { label: string; href: Route }
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 pb-3">
      <h2 className="font-heading text-xl font-extrabold tracking-[-0.02em]">{title}</h2>
      {action && (
        <Link
          href={action.href}
          className="text-primary hover:text-primary/80 text-xs font-semibold transition-colors"
        >
          {action.label} →
        </Link>
      )}
    </div>
  )
}
