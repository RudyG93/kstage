import { AuthForm } from '@/components/auth/auth-form'
import { ProviderButtons } from '@/components/auth/provider-buttons'
import { signIn } from '@/lib/auth/actions'
import { recallNext } from '@/lib/auth/next-cookie'
import { safeNextPath } from '@/lib/auth/next-path'
import { getT } from '@/lib/i18n/server'
import type { PlainMessage } from '@/lib/i18n/translate'

export async function generateMetadata() {
  const t = await getT()
  return { title: t('Sign in') }
}

// Retours d'échec de /auth/callback. Codes fermés : on n'affiche jamais un
// texte venu de l'URL.
const OAUTH_ERRORS: Record<string, PlainMessage> = {
  oauth: 'That sign-in didn’t go through. Please try again, or use your email.',
  cancelled: 'Sign-in cancelled — nothing was created.',
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; deleted?: string; next?: string | string[] }>
}) {
  const t = await getT()
  const { error, deleted, next: rawNext } = await searchParams
  const message = error ? OAUTH_ERRORS[error] : undefined
  // Retour d'un échec Google/Discord : la page à rejoindre est dans le cookie.
  const next = safeNextPath(rawNext) ?? (message ? await recallNext() : null)

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6">
      <div className="mx-auto max-w-sm space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">{t('Sign in')}</h1>
        {message && (
          <p role="alert" className="text-destructive text-sm">
            {t(message)}
          </p>
        )}
        {deleted && (
          <p role="status" className="text-teal text-sm">
            {t('Your account is deleted, along with everything in it.')}
          </p>
        )}
        <ProviderButtons next={next} />
        <AuthForm mode="login" action={signIn} next={next} />
      </div>
    </div>
  )
}
