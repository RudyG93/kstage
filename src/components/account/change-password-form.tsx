'use client'

import { useActionState } from 'react'
import { PasswordInput } from '@/components/auth/password-input'
import { Button } from '@/components/ui/button'
import { updatePassword, type AuthResult } from '@/lib/auth/actions'
import { PASSWORD_MIN } from '@/lib/auth/validation'
import { FormError } from '@/components/ui/form'

export function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState<AuthResult, FormData>(updatePassword, null)
  const error = state !== null && 'error' in state ? state.error : null
  const ok = state !== null && 'ok' in state

  return (
    <div className="bg-card space-y-6 rounded-lg border p-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">Password</h2>
        <p className="text-muted-foreground text-sm">
          You&apos;ll need your current one. Changing it signs you out on every other device.
        </p>
      </div>

      <form action={formAction} className="space-y-5">
        <div className="space-y-1.5">
          <label htmlFor="current" className="text-sm font-medium">
            Current password
          </label>
          <PasswordInput id="current" name="current" autoComplete="current-password" required />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="password" className="text-sm font-medium">
            New password
          </label>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="new-password"
            required
            minLength={PASSWORD_MIN}
          />
          <p className="text-muted-foreground text-xs">
            At least {PASSWORD_MIN} characters, one uppercase letter and one digit.
          </p>
        </div>

        {error && <FormError>{error}</FormError>}
        {ok && (
          <p role="status" className="text-teal text-sm">
            Password updated — your other devices are signed out.
          </p>
        )}

        <Button type="submit" disabled={pending} className="w-full">
          {pending ? 'Updating…' : 'Update password'}
        </Button>
      </form>
    </div>
  )
}
