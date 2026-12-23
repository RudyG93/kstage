'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { OtpInput } from './otp-input'
import { verifySignupOtp, resendSignupOtp, type AuthState } from '@/lib/auth/actions'
import { OTP_LENGTH } from '@/lib/auth/validation'
import { inputClass } from '@/components/ui/form'
import { useT } from '#i18n'

const RESEND_COOLDOWN = 60

/**
 * Vérification du code d'inscription. `initialEmail` vide = mode récupération
 * (§1.4) : l'user a fermé la page, il arrive sur /signup/verify et saisit son
 * email manuellement avant le code.
 */
export function OtpForm({ initialEmail = '' }: { initialEmail?: string }) {
  const t = useT()
  const [state, formAction, pending] = useActionState<AuthState, FormData>(verifySignupOtp, null)
  const [email, setEmail] = useState(initialEmail)
  const [cooldown, setCooldown] = useState(0)
  const resending = useRef(false)
  const knownEmail = initialEmail.length > 0

  useEffect(() => {
    if (cooldown <= 0) return
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(id)
  }, [cooldown])

  async function resend() {
    if (cooldown > 0 || resending.current) return
    if (!email.includes('@')) {
      toast.error(t('Enter your email first.'))
      return
    }
    resending.current = true
    const res = await resendSignupOtp(email)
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
        <OtpInput length={OTP_LENGTH} name="token" disabled={pending} invalid={!!state?.error} />
      </div>

      {state?.error && (
        <p role="alert" className="text-destructive text-center text-sm">
          {t(state.error)}
        </p>
      )}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? t('Verifying…') : t('Verify')}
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
