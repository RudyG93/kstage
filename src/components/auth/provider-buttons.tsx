import type { ComponentType } from 'react'
import { SiDiscord, SiGoogle, SiX } from '@icons-pack/react-simple-icons'
import { buttonVariants } from '@/components/ui/button'
import { getEnabledProviders, type OAuthProviderId } from '@/lib/auth/providers'
import { cn } from '@/lib/utils'
import { getT } from '@/lib/i18n/server'

const ICONS: Record<OAuthProviderId, ComponentType<{ className?: string }>> = {
  google: SiGoogle,
  discord: SiDiscord,
  x: SiX,
}

/** Boutons « Continue with … » — rien si aucun service n'est activé. */
export async function ProviderButtons({ next = null }: { next?: string | null }) {
  const t = await getT()
  const providers = await getEnabledProviders()
  if (providers.length === 0) return null
  const query = next ? `?next=${encodeURIComponent(next)}` : ''

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {providers.map(({ id, label }) => {
          const Icon = ICONS[id]
          return (
            // <a> et non <Link> : c'est une redirection serveur vers un autre
            // site, à ne jamais précharger.
            <a
              key={id}
              href={`/auth/sign-in/${id}${query}`}
              rel="nofollow"
              className={cn(buttonVariants({ variant: 'outline' }), 'h-10 w-full gap-2')}
            >
              <Icon className="size-4" aria-hidden />
              {t('Continue with {service}', { service: label })}
            </a>
          )
        })}
      </div>
      <div className="text-muted-foreground flex items-center gap-3 text-xs">
        <span className="bg-border h-px flex-1" aria-hidden />
        {t('or with email')}
        <span className="bg-border h-px flex-1" aria-hidden />
      </div>
    </div>
  )
}
