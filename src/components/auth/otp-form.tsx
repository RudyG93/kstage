'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { OtpInput } from './otp-input'
import { verifySignupOtp, resendSignupOtp } from '@/lib/auth/actions'
import { useServerForm } from '@/hooks/use-server-form'
import { reachable } from '@/lib/reachable'
import { OTP_LENGTH } from '@/lib/auth/validation'
import { inputClass } from '@/components/ui/form'
import { useT } from '#i18n'

const RESEND_COOLDOWN = 60

/**
 * Vérification du code d'inscription. `initialEmail` vide = mode récupération :
 * l'user a fermé la page, il arrive sur /signup/verify et saisit son
 * email manuellement avant le code.
 */
export function OtpForm({ initialEmail = '' }: { initialEmail?: string }) {
  const t = useT()
  const { error, pending, form } = useServerForm(verifySignupOtp)
  const [email, setEmail] = useState(initialEmail)
  const [cooldown, setCooldown] = useState(0)
  const [resending, setResending] = useState(false)
  const knownEmail = initialEmail.length > 0

  useEffect(() => {
    if (cooldown <= 0) return
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(id)
  }, [cooldown])

  async function resend() {
    if (cooldown > 0 || resending) return
    if (!email.includes('@')) {
      toast.error(t('Enter your email first.'))
      return
    }
    setResending(true)
    const res = await reachable(resendSignupOtp)(email)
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
      {knownEmail ? (
        <>
          <p className="text-muted-foreground text-sm">
            {t.rich('We sent a {n}-digit code to {email}.', {
              n: OTP_LENGTH,
              email: <span className="text-foreground font-medium">{email}</span>,
            })}
          </p>
          <input type="hidden" name="email" value={email} />
        </>
      ) : (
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
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </div>
      )}

      <div className="space-y-1.5">
        <span className="block text-center text-sm font-medium">{t('Verification code')}</span>
        <OtpInput length={OTP_LENGTH} name="token" disabled={pending} invalid={error !== null} />
      </div>

      {error && (
        <p role="alert" className="text-destructive text-center text-sm">
          {t(error)}
        </p>
      )}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? t('Verifying…') : t('Verify')}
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
