'use client'

import { useActionState } from 'react'
import Link from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { requestPasswordReset, type AuthState } from '@/lib/auth/actions'
import { inputClass } from '@/components/ui/form'
import { useT } from '#i18n'

export function RequestResetForm() {
  const t = useT()
  const [state, formAction, pending] = useActionState<AuthState, FormData>(
    requestPasswordReset,
    null,
  )

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="email" className="text-sm font-medium">
          {t('Email')}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className={inputClass}
        />
      </div>

      {state?.error && (
        <p role="alert" className="text-destructive text-sm">
          {t(state.error)}
        </p>
      )}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? t('Sending…') : t('Send reset code')}
      </Button>

      <p className="text-muted-foreground text-center text-sm">
        {t('Remembered it?')}{' '}
        <Link href="/login" className="text-foreground underline">
          {t('Sign in')}
        </Link>
      </p>
    </form>
  )
}
