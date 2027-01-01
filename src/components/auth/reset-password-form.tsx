'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { OtpInput } from './otp-input'
import { PasswordInput } from './password-input'
import { resetPassword, resendRecoveryOtp } from '@/lib/auth/actions'
import { useServerForm } from '@/hooks/use-server-form'
import { reachable } from '@/lib/reachable'
import { PASSWORD_MIN, OTP_LENGTH } from '@/lib/auth/validation'
import { useT } from '#i18n'

const RESEND_COOLDOWN = 60

export function ResetPasswordForm({ email }: { email: string }) {
  const t = useT()
  const { error, pending, form } = useServerForm(resetPassword)
  const [cooldown, setCooldown] = useState(0)
  const [resending, setResending] = useState(false)

  useEffect(() => {
    if (cooldown <= 0) return
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(id)
  }, [cooldown])

  async function resend() {
    if (cooldown > 0 || resending) return
    setResending(true)
    const res = await reachable(resendRecoveryOtp)(email)
    setResending(false)
    if ('error' in res) {
      toast.error(t(res.error))
      return
    }
    toast.success(t('A new code is on its way.'))
    setCooldown(RESEND_COOLDOWN)
  }

  return (
    <form {...form} className="space-y-4">
      <input type="hidden" name="email" value={email} />

      <div className="space-y-1.5">
        <span className="block text-center text-sm font-medium">{t('Verification code')}</span>
        <OtpInput length={OTP_LENGTH} name="token" disabled={pending} invalid={error !== null} />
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

      {error && (
        <p role="alert" className="text-destructive text-center text-sm">
          {t(error)}
        </p>
      )}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? t('Updating…') : t('Set new password')}
      </Button>

      <button
        type="button"
        onClick={resend}
        disabled={cooldown > 0 || resending}
        className="text-muted-foreground hover:text-foreground w-full text-center text-sm underline underline-offset-4 disabled:no-underline disabled:opacity-60"
      >
        {cooldown > 0 ? t('Resend code in {n}s', { n: cooldown }) : t('Resend code')}
      </button>
    </form>
  )
}
