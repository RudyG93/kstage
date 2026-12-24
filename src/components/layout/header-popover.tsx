'use client'

import type { CSSProperties, ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Petit menu du header, avec l'élément `popover` du navigateur : il se ferme
 * tout seul (Échap, clic à côté) et n'ajoute aucun script de positionnement.
 */
export function HeaderPopover({
  id,
  label,
  trigger,
  triggerClassName,
  children,
}: {
  id: string
  label: string
  trigger: ReactNode
  triggerClassName?: string
  children: ReactNode
}) {
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label={label}
        style={{ anchorName: `--${id}` } as CSSProperties}
        className={cn(
          'text-muted-foreground hover:text-foreground hover:bg-hover focus-visible:ring-ring/50 inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors outline-none focus-visible:ring-2',
          triggerClassName,
        )}
      >
        {trigger}
      </button>
      {/* Ce `onClick` reçoit les clics (et Entrée) des vrais liens et boutons du menu. */}
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
      <div
        id={id}
        popover="auto"
        onClick={(event) => {
          // Le menu vit dans le header : changer de page ne le démonte pas.
          const target = event.target as Element
          if (target.closest('a, [type=submit], [data-close-menu]'))
            event.currentTarget.hidePopover()
        }}
        style={{ positionAnchor: `--${id}` } as CSSProperties}
        className="header-popover bg-card text-foreground open:animate-in open:fade-in-0 open:slide-in-from-top-1 min-w-44 rounded-lg border p-1 shadow-lg duration-150"
      >
        {children}
      </div>
    </>
  )
}
