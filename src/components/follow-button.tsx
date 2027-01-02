'use client'

import { useOptimistic, useTransition } from 'react'
import { HeartIcon } from 'lucide-react'
import { toast } from 'sonner'
import { AuthLink } from '@/components/auth/auth-link'
import { toggleFollow } from '@/lib/follows/actions'
import { reachable } from '@/lib/reachable'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'
import type { Translate } from '@/lib/i18n/translate'

/** Au premier groupe suivi sans compte : dire où il est gardé, une seule fois. */
function announceGuestFollow(t: Translate) {
  toast(t('Saved in this browser'), {
    description: t('Create a free account to keep your groups and get reminders.'),
    duration: 8000,
    action: (
      <AuthLink href="/signup" className="shrink-0 text-xs font-semibold underline">
        {t('Sign up')}
      </AuthLink>
    ),
  })
}

/** Un cœur seul : sur une photo, en tête de page, ou au bout d'une ligne. */
const HEARTS = {
  card: {
    button: 'size-9 bg-black/55 hover:bg-black/70 focus-visible:ring-3',
    heart: 'size-5',
    off: 'text-white',
  },
  hero: {
    button: 'size-12 bg-black/55 hover:bg-black/70 focus-visible:ring-3',
    heart: 'size-6',
    off: 'text-white',
  },
  row: {
    button: 'size-7 hover:bg-secondary focus-visible:ring-2',
    heart: 'size-3.5',
    off: 'text-muted-foreground hover:text-foreground',
  },
}

/** Marche avec ou sans compte : c'est `toggleFollow` qui choisit où enregistrer. */
export function FollowButton({
  groupId,
  name,
  initialFollowing,
  look,
  showName = false,
}: {
  groupId: string
  /** Qui l'on suit : un cœur ne le dit pas à qui écoute la page. */
  name: string
  initialFollowing: boolean
  look: 'pill' | keyof typeof HEARTS
  /** Sur la page d'une sous-unité : écrire quel groupe on suit. */
  showName?: boolean
}) {
  const t = useT()
  const [optimistic, setOptimistic] = useOptimistic(initialFollowing)
  const [pending, startTransition] = useTransition()

  function onClick() {
    startTransition(async () => {
      setOptimistic(!optimistic)
      // Refusé : `useOptimistic` remet le cœur comme avant, encore faut-il dire pourquoi.
      const result = await reachable(toggleFollow)(groupId, optimistic)
      if ('error' in result) toast.error(t(result.error))
      else if (!optimistic && result.guestTotal === 1) announceGuestFollow(t)
    })
  }

  if (look === 'pill')
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        aria-pressed={optimistic}
        className={cn(
          'label-data-inline focus-visible:ring-ring/50 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs whitespace-nowrap transition-colors outline-none focus-visible:ring-2',
          optimistic
            ? 'border-rose/50 text-rose bg-page/60 border'
            : 'bg-foreground text-background',
        )}
      >
        <HeartIcon className={cn('size-3', optimistic && 'fill-current')} aria-hidden />
        {showName
          ? t(optimistic ? 'Following {name}' : 'Follow {name}', { name })
          : t(optimistic ? 'Following' : 'Follow')}
      </button>
    )

  const { button, heart, off } = HEARTS[look]
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      // Le nom ne change pas : c'est « activé » ou non qui dit si on le suit.
      aria-label={t('Follow {name}', { name })}
      aria-pressed={optimistic}
      className={cn(
        'focus-visible:ring-ring/50 flex cursor-pointer items-center justify-center rounded-full transition outline-none',
        button,
      )}
    >
      <HeartIcon className={cn(heart, optimistic ? 'fill-live text-live' : off)} aria-hidden />
    </button>
  )
}
