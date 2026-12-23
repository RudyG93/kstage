'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { updateProfile, type ProfileState } from '@/lib/profiles/actions'
import { USERNAME_MAX, USERNAME_MIN } from '@/lib/profiles/validation'

/** Choix du pseudo pour un compte créé via un service externe. */
export function UsernameStep() {
  const [state, formAction, pending] = useActionState<ProfileState, FormData>(updateProfile, null)

  return (
    <form action={formAction} className="space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-bold tracking-tight">Pick your username</h1>
        <p className="text-muted-foreground text-sm">
          It’s the only name other fans see — not your real one.
        </p>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="username" className="text-sm font-medium">
          Username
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
          className="bg-background focus-visible:ring-ring/50 h-9 w-full rounded-lg border px-3 text-base outline-none focus-visible:ring-3 md:text-sm"
        />
        <p id="username-hint" className="text-muted-foreground text-xs">
          {USERNAME_MIN}–{USERNAME_MAX} letters, numbers or underscores.
        </p>
      </div>
      {state && 'error' in state && (
        <p role="alert" className="text-destructive text-sm">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-full">
        Continue
      </Button>
    </form>
  )
}
