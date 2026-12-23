import { AuthForm } from '@/components/auth/auth-form'
import { ProviderButtons } from '@/components/auth/provider-buttons'
import { signIn } from '@/lib/auth/actions'

export const metadata = { title: 'Sign in' }

// Retours d'échec de /auth/callback. Codes fermés : on n'affiche jamais un
// texte venu de l'URL.
const OAUTH_ERRORS: Record<string, string> = {
  oauth: 'That sign-in didn’t go through. Please try again, or use your email.',
  cancelled: 'Sign-in cancelled — nothing was created.',
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const { error } = await searchParams
  const message = error ? OAUTH_ERRORS[error] : undefined

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6">
      <div className="mx-auto max-w-sm space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Sign in</h1>
        {message && (
          <p role="alert" className="text-destructive text-sm">
            {message}
          </p>
        )}
        <ProviderButtons />
        <AuthForm mode="login" action={signIn} />
      </div>
    </div>
  )
}
