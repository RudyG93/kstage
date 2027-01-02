import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Les blocs d'une colonne de côté : chaque page empile les siens. */
export function RailStack({ children }: { children: ReactNode }) {
  return <div className="space-y-4">{children}</div>
}

/**
 * Une colonne de côté. Elle défile AVEC la page, et s'arrête quand on arrive à sa
 * fin. Fixée par le haut, une colonne plus haute que l'écran cachait son dernier
 * bloc jusqu'au bout du contenu central : les trois colonnes semblaient défiler
 * l'une après l'autre. La hauteur minimale garde les courtes en haut de l'écran.
 */
export function Rail({
  className,
  label,
  children,
}: {
  className?: string
  /** Pour qui écoute la page : sans nom, deux colonnes de côté se confondent. */
  label?: string
  children: ReactNode
}) {
  return (
    <aside
      aria-label={label}
      className={cn('shrink-0 lg:flex lg:flex-col lg:justify-end', className)}
    >
      <div className="lg:sticky lg:bottom-4 lg:min-h-[calc(100dvh-6rem)]">{children}</div>
    </aside>
  )
}
