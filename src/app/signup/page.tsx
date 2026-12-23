import { AuthForm } from '@/components/auth/auth-form'
import { ProviderButtons } from '@/components/auth/provider-buttons'
import { signUp } from '@/lib/auth/actions'
import { safeNextPath } from '@/lib/auth/next-path'

export const metadata = { title: 'Sign up' }

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>
}) {
  const next = safeNextPath((await searchParams).next)

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6">
      <div className="mx-auto max-w-sm space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Sign up</h1>
        <ProviderButtons next={next} />
        <AuthForm mode="signup" action={signUp} next={next} />
      </div>
    </div>
  )
}
