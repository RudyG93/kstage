'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { FormError, inputClass } from '@/components/ui/form'
import { updateProfile, type ProfileState } from '@/lib/profiles/actions'
import { USERNAME_MAX, USERNAME_MIN } from '@/lib/profiles/validation'
import { useT } from '#i18n'

/** Choix du pseudo pour un compte créé via un service externe. */
export function UsernameStep() {
  const t = useT()
  const [state, formAction, pending] = useActionState<ProfileState, FormData>(updateProfile, null)

  return (
    <form action={formAction} className="space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-bold tracking-tight">{t('Pick your username')}</h1>
        <p className="text-muted-foreground text-sm">
          {t('It’s the only name other fans see — not your real one.')}
        </p>
      </div>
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
          aria-describedby="username-hint"
          className={inputClass}
        />
        <p id="username-hint" className="text-muted-foreground text-xs">
          {t('{min}–{max} characters · letters, numbers and underscores.', {
            min: USERNAME_MIN,
            max: USERNAME_MAX,
          })}
        </p>
      </div>
      {state && 'error' in state && <FormError>{t(state.error)}</FormError>}
      <Button type="submit" disabled={pending} className="w-full">
        {t('Continue')}
      </Button>
    </form>
  )
}
