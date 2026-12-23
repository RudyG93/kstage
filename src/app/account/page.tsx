import { redirect } from 'next/navigation'
import { AccountForm } from '@/components/account/account-form'
import { ChangePasswordForm } from '@/components/account/change-password-form'
import { InstallPrompt } from '@/components/notifications/install-prompt'
import { PushToggle } from '@/components/notifications/push-toggle'
import { NotificationPrefs } from '@/components/notifications/notification-prefs'
import { CalendarFeed } from '@/components/account/calendar-feed'
import { createClient } from '@/lib/supabase/server'
import { getNotificationPrefs } from '@/lib/notifications/queries'
import { getProfile } from '@/lib/profiles/queries'
import { getViewerTimeZone } from '@/lib/profiles/timezone'
import { SITE_URL } from '@/lib/site'
import { getT } from '@/lib/i18n/server'

export async function generateMetadata() {
  const t = await getT()
  return { title: t('Account settings') }
}

export default async function AccountPage() {
  const t = await getT()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [profile, notificationPrefs, { data: calendarFeed }] = await Promise.all([
    getProfile(user.id),
    getNotificationPrefs(),
    supabase.from('calendar_feeds').select('token').maybeSingle(),
  ])
  // Compte créé via Google/Discord/X : pas de mot de passe, donc rien à changer
  // (le formulaire exige l'actuel et échouerait toujours).
  const providers: unknown = user.app_metadata.providers
  const hasPassword = Array.isArray(providers) && providers.includes('email')
  const feedUrl = calendarFeed ? `${SITE_URL}/api/ical/${calendarFeed.token}.ics` : null

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="font-heading text-2xl font-bold tracking-tight">
            {t('Account settings')}
          </h1>
          <p className="text-muted-foreground text-sm">
            {t('Your username and avatar appear on your profile page.')}
          </p>
        </div>
        <AccountForm
          email={user.email ?? ''}
          username={profile?.username ?? ''}
          avatarUrl={profile?.avatar_url ?? null}
          timezone={await getViewerTimeZone()}
        />

        <section id="notifications" className="scroll-mt-20 space-y-3">
          <h2 className="font-heading text-lg font-semibold tracking-tight">
            {t('Notifications')}
          </h2>
          <InstallPrompt />
          <PushToggle />
          <NotificationPrefs initial={notificationPrefs} />
          <CalendarFeed feedUrl={feedUrl} />
        </section>

        {hasPassword && <ChangePasswordForm />}
      </div>
    </div>
  )
}
