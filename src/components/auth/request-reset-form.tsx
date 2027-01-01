'use client'

import Link from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { requestPasswordReset } from '@/lib/auth/actions'
import { useServerForm } from '@/hooks/use-server-form'
import { inputClass } from '@/components/ui/form'
import { useT } from '#i18n'

export function RequestResetForm() {
  const t = useT()
  const { error, pending, form } = useServerForm(requestPasswordReset)

  return (
    <form {...form} className="space-y-4">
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

      {error && (
        <p role="alert" className="text-destructive text-sm">
          {t(error)}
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
