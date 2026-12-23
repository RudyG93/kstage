import { AuthForm } from '@/components/auth/auth-form'
import { ProviderButtons } from '@/components/auth/provider-buttons'
import { signUp } from '@/lib/auth/actions'

export const metadata = { title: 'Sign up' }

export default function SignupPage() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6">
      <div className="mx-auto max-w-sm space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Sign up</h1>
        <ProviderButtons />
        <AuthForm mode="signup" action={signUp} />
      </div>
    </div>
  )
}
