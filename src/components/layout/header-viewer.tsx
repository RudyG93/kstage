import Link from '@/components/ui/link'
import { BellIcon } from 'lucide-react'
import { AuthMenu } from '@/components/auth/auth-menu'
import { RememberTimeZone } from '@/components/layout/remember-time-zone'
import { SavedPages } from '@/components/layout/saved-pages'
import { getViewer } from '@/lib/supabase/viewer'
import { getT } from '@/lib/i18n/server'

/**
 * Cluster user du header (cloche → réglages notifs + menu compte) — le SEUL
 * morceau du shell qui dépend du viewer. Async sous <Suspense> :
 * le layout racine redevient synchrone et le chrome statique
 * n'attend plus l'auth — forme requise par cacheComponents.
 */
export async function HeaderViewer() {
  const t = await getT()
  const { user, profile } = await getViewer()
  return (
    <>
      {user && <RememberTimeZone known={profile?.settings?.device_time_zone ?? null} />}
      <SavedPages viewer={user?.id ?? 'guest'} />
      {user && (
        <Link
          href="/account#notifications"
          aria-label={t('Notification settings')}
          className="text-muted-foreground hover:text-foreground relative shrink-0 p-1 transition-colors"
        >
          {/* Pas de dot : il suggérait une notification en attente alors qu'il
              était décoratif (audit UX 2026-07-04). */}
          <BellIcon className="size-[18px]" />
        </Link>
      )}
      <AuthMenu
        email={user?.email ?? null}
        username={profile?.username ?? null}
        avatarUrl={profile?.avatar_url ?? null}
      />
    </>
  )
}
