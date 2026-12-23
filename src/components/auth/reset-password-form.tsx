'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { OtpInput } from './otp-input'
import { PasswordInput } from './password-input'
import { resetPassword, resendRecoveryOtp, type AuthState } from '@/lib/auth/actions'
import { PASSWORD_MIN, OTP_LENGTH } from '@/lib/auth/validation'
import { useT } from '#i18n'

const RESEND_COOLDOWN = 60

export function ResetPasswordForm({ email }: { email: string }) {
  const t = useT()
  const [state, formAction, pending] = useActionState<AuthState, FormData>(resetPassword, null)
  const [cooldown, setCooldown] = useState(0)
  const resending = useRef(false)

  useEffect(() => {
    if (cooldown <= 0) return
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(id)
  }, [cooldown])

  async function resend() {
    if (cooldown > 0 || resending.current) return
    resending.current = true
    const res = await resendRecoveryOtp(email)
    resending.current = false
    if ('error' in res) {
      toast.error(t(res.error))
      return
    }
    toast.success(t('A new code is on its way.'))
    setCooldown(RESEND_COOLDOWN)
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="email" value={email} />

      <div className="space-y-1.5">
        <span className="block text-center text-sm font-medium">{t('Verification code')}</span>
        <OtpInput length={OTP_LENGTH} name="token" disabled={pending} invalid={!!state?.error} />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="password" className="text-sm font-medium">
          {t('New password')}
        </label>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="new-password"
          required
          minLength={PASSWORD_MIN}
        />
        <p className="text-muted-foreground text-xs">
          {t('At least {n} characters. A short sentence works well.', { n: PASSWORD_MIN })}
        </p>
      </div>

      {state?.error && (
        <p role="alert" className="text-destructive text-center text-sm">
          {t(state.error)}
        </p>
      )}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? t('Updating…') : t('Set new password')}
      </Button>

      <button
        type="button"
        onClick={resend}
        disabled={cooldown > 0}
        className="text-muted-foreground hover:text-foreground w-full text-center text-sm underline underline-offset-4 disabled:no-underline disabled:opacity-60"
      >
        {cooldown > 0 ? t('Resend code in {n}s', { n: cooldown }) : t('Resend code')}
      </button>
    </form>
  )
}
