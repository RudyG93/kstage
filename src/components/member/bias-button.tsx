'use client'

import { useOptimistic, useTransition } from 'react'
import { StarIcon } from 'lucide-react'
import { toast } from 'sonner'
import { setBias } from '@/lib/profiles/actions'
import { reachable } from '@/lib/reachable'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

/** Choisir son bias depuis sa page, sans passer par le profil. */
export function BiasButton({ memberId, isBias }: { memberId: string; isBias: boolean }) {
  const t = useT()
  const [chosen, setChosen] = useOptimistic(isBias)
  const [pending, startTransition] = useTransition()

  const toggle = () =>
    startTransition(async () => {
      setChosen(!chosen)
      const result = await reachable(setBias)(chosen ? null : memberId)
      if ('error' in result) toast.error(t(result.error))
    })

  return (
    <button
      type="button"
      aria-pressed={chosen}
      disabled={pending}
      onClick={toggle}
      className={cn(
        'focus-visible:ring-ring/50 inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors outline-none focus-visible:ring-2',
        chosen
          ? 'border-primary/40 bg-primary/15 text-primary'
          : 'bg-foreground text-background border-transparent',
      )}
    >
      <StarIcon className={cn('size-4', chosen && 'fill-current')} aria-hidden />
      {chosen ? t('Your bias') : t('Make it my bias')}
    </button>
  )
}
