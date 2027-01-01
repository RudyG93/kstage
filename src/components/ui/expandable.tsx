'use client'

import { useId, useRef, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useKeptState } from '@/hooks/use-kept-state'
import { useT } from '#i18n'

/**
 * La suite d'une liste, à déplier et à REPLIER. Le bouton reste sous la liste ;
 * au repli, il revient sous les yeux au lieu de laisser le visiteur plus bas.
 */
export function Expandable({
  name,
  more,
  children,
}: {
  /** Une page a plusieurs listes : chacune se retrouve ouverte au retour. */
  name: string
  more: string
  children: ReactNode
}) {
  const t = useT()
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const [isOpen, setIsOpen] = useKeptState(name, false)

  function toggle() {
    flushSync(() => setIsOpen(!isOpen))
    if (isOpen) button.current?.scrollIntoView({ block: 'center' })
  }

  return (
    <>
      {/* `hidden`, pas absent : les moteurs de recherche lisent toute la liste. */}
      <div id={id} hidden={!isOpen} className="border-t">
        {children}
      </div>
      <button
        ref={button}
        type="button"
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={toggle}
        className="hover:bg-hover text-muted-foreground flex min-h-11 w-full cursor-pointer items-center justify-center border-t text-xs font-medium transition-colors"
      >
        {isOpen ? t('Show less') : more}
      </button>
    </>
  )
}
