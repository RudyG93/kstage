'use client'

import { useOptimistic, useTransition } from 'react'
import { HeartIcon } from 'lucide-react'
import { toast } from 'sonner'
import { AuthLink } from '@/components/auth/auth-link'
import { Button } from '@/components/ui/button'
import { toggleFollow } from '@/lib/follows/actions'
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

/** Marche avec ou sans compte : c'est `toggleFollow` qui choisit où enregistrer. */
export function FollowButton({
  groupId,
  groupName,
  initialFollowing,
  className,
  iconOnly = false,
  large = false,
  pill = false,
  subtle = false,
}: {
  groupId: string
  /** Quand la page est celle d'une sous-unité : dire quel groupe on suit. */
  groupName?: string
  initialFollowing: boolean
  className?: string
  // Variante cœur-seul pour les cards en overlay sur image (§3.4).
  iconOnly?: boolean
  // Variante agrandie (bandeau page artiste §3.5).
  large?: boolean
  // Variante pilule Data Desk (bannière groupe §7.6.1) : FOLLOW = encre pleine,
  // FOLLOWING = outline rose + cœur rempli.
  pill?: boolean
  // Variante discrète pour les LIGNES DE LISTE (Trending…) : cœur nu, petit,
  // sans fond — le rond noir iconOnly est pensé pour les overlays sur image
  // et jurait sur une liste (retour Rudy 2026-07-12).
  subtle?: boolean
}) {
  const t = useT()
  const [optimistic, setOptimistic] = useOptimistic(initialFollowing)
  const [pending, startTransition] = useTransition()

  const pillClass = cn(
    'label-data-inline inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
    optimistic ? 'border border-rose/50 text-rose bg-page/60' : 'bg-foreground text-background',
  )

  // Bouton rond cœur-seul posé sur l'image : fond sombre translucide pour le
  // contraste, cœur rempli rouge si suivi, contour blanc sinon.
  const iconClass = cn(
    'flex cursor-pointer items-center justify-center rounded-full bg-black/55 transition hover:bg-black/70 focus-visible:ring-3 focus-visible:ring-ring/50 outline-none',
    large ? 'size-12' : 'size-9',
  )
  const heartSize = large ? 'size-6' : 'size-5'

  const subtleClass =
    'flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring/50 outline-none'

  function onClick() {
    startTransition(async () => {
      setOptimistic(!optimistic)
      try {
        const result = await toggleFollow(groupId, optimistic)
        if ('error' in result) toast.error(t(result.error))
        else if (!optimistic && result.guestTotal === 1) announceGuestFollow(t)
      } catch {
        // useOptimistic se réinitialise seul en fin de transition — sans ce
        // catch l'échec (réseau, RLS) était totalement silencieux : l'user
        // croyait que son clic n'avait rien fait.
        toast.error(t('Couldn’t update follow — please try again.'))
      }
    })
  }

  if (pill) {
    const pillLabel = groupName
      ? t(optimistic ? 'Following {name}' : 'Follow {name}', { name: groupName })
      : t(optimistic ? 'Following' : 'Follow')
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        aria-pressed={optimistic}
        className={cn(pillClass, className)}
      >
        <HeartIcon className={cn('size-3', optimistic && 'fill-current')} aria-hidden />
        {pillLabel}
      </button>
    )
  }

  if (subtle) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        aria-pressed={optimistic}
        aria-label={optimistic ? t('Unfollow') : t('Follow')}
        className={cn(subtleClass, className)}
      >
        <HeartIcon
          className={cn(
            'size-3.5',
            optimistic ? 'fill-live text-live' : 'text-muted-foreground hover:text-foreground',
          )}
          aria-hidden
        />
      </button>
    )
  }

  if (iconOnly) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        aria-pressed={optimistic}
        aria-label={optimistic ? t('Unfollow') : t('Follow')}
        className={cn(iconClass, className)}
      >
        <HeartIcon
          className={cn(heartSize, optimistic ? 'fill-live text-live' : 'text-white')}
          aria-hidden
        />
      </button>
    )
  }

  return (
    <Button
      type="button"
      variant={optimistic ? 'secondary' : 'outline'}
      size="sm"
      onClick={onClick}
      disabled={pending}
      aria-pressed={optimistic}
      className={className}
    >
      <HeartIcon className={cn('size-3.5', optimistic && 'fill-current')} aria-hidden />
      {optimistic ? t('Following') : t('Follow')}
    </Button>
  )
}
