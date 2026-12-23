'use client'

import { useActionState } from 'react'
import Link from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { PasswordInput } from '@/components/auth/password-input'
import { USERNAME_MIN, USERNAME_MAX } from '@/lib/profiles/validation'
import { PASSWORD_MIN } from '@/lib/auth/validation'
import { withNext } from '@/lib/auth/next-path'
import type { AuthFormState } from '@/lib/auth/actions'
import { inputClass } from '@/components/ui/form'
import { useT } from '#i18n'

type AuthAction = (state: AuthFormState, formData: FormData) => Promise<AuthFormState>

export function AuthForm({
  mode,
  action,
  next = null,
}: {
  mode: 'login' | 'signup'
  action: AuthAction
  /** Page où revenir une fois connecté. */
  next?: string | null
}) {
  const t = useT()
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(action, null)
  const isLogin = mode === 'login'

  return (
    <form action={formAction} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      {!isLogin && (
        <div className="space-y-1.5">
          <label htmlFor="username" className="text-sm font-medium">
            {t('Username')}
          </label>
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            required
            minLength={USERNAME_MIN}
            maxLength={USERNAME_MAX}
            pattern="[A-Za-z0-9_]+"
            defaultValue={state?.values.username}
            className={inputClass}
          />
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="email" className="text-sm font-medium">
          {isLogin ? t('Email or username') : t('Email')}
        </label>
        <input
          id="email"
          name="email"
          type={isLogin ? 'text' : 'email'}
          autoComplete={isLogin ? 'username' : 'email'}
          required
          defaultValue={state?.values.email}
          className={inputClass}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="password" className="text-sm font-medium">
          {t('Password')}
        </label>
        <PasswordInput
          id="password"
          name="password"
          autoComplete={isLogin ? 'current-password' : 'new-password'}
          required
          minLength={isLogin ? undefined : PASSWORD_MIN}
        />
        {isLogin ? (
          <div className="text-right">
            <Link
              href="/reset-password"
              className="text-muted-foreground hover:text-foreground text-xs underline underline-offset-4"
            >
              {t('Forgot password?')}
            </Link>
          </div>
        ) : (
          <p className="text-muted-foreground text-xs">
            {t('At least {n} characters. A short sentence works well.', { n: PASSWORD_MIN })}
          </p>
        )}
      </div>

      {state?.error && (
        <p role="alert" className="text-destructive text-sm">
          {t(state.error)}
        </p>
      )}

      <Button type="submit" disabled={pending} className="w-full">
        {isLogin ? t('Sign in') : t('Sign up')}
      </Button>

      <p className="text-muted-foreground text-center text-sm">
        {isLogin ? (
          <>
            {t('No account yet?')}{' '}
            <Link href={withNext('/signup', next)} className="text-foreground underline">
              {t('Sign up')}
            </Link>
          </>
        ) : (
          <>
            {t('Already have an account?')}{' '}
            <Link href={withNext('/login', next)} className="text-foreground underline">
              {t('Sign in')}
            </Link>
          </>
        )}
      </p>
    </form>
  )
}
