'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { FormError, inputClass } from '@/components/ui/form'
import { useServerForm } from '@/hooks/use-server-form'
import { deleteAccount } from '@/lib/profiles/actions'
import { useT } from '#i18n'

/** Le bouton qu'on vient de presser disparaît : le clavier passe au champ. */
const takeFocus = (input: HTMLInputElement | null) => input?.focus()

/** Rien ne ramène un compte supprimé : on écrit son nom avant. */
export function DeleteAccount({ name }: { name: string }) {
  const t = useT()
  const [isOpen, setIsOpen] = useState(false)
  const { error, pending, form } = useServerForm(deleteAccount)

  return (
    <section className="bg-card space-y-5 rounded-lg border p-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">{t('Delete my account')}</h2>
        <p className="text-muted-foreground text-sm">
          {t(
            'Your profile, the groups you follow, your reminders and your likes are erased right away. This can’t be undone.',
          )}
        </p>
      </div>

      {isOpen ? (
        <form {...form} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="name-to-delete" className="text-sm font-medium">
              {t.rich('Type {name} to confirm', {
                name: <strong className="text-destructive">{name}</strong>,
              })}
            </label>
            <input
              ref={takeFocus}
              id="name-to-delete"
              name="name"
              required
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={error !== null || undefined}
              className={inputClass}
            />
          </div>
          {error && <FormError>{t(error)}</FormError>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? t('Deleting…') : t('Delete for good')}
            </Button>
            <Button variant="ghost" disabled={pending} onClick={() => setIsOpen(false)}>
              {t('Cancel')}
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="destructive" onClick={() => setIsOpen(true)}>
          {t('Delete my account')}
        </Button>
      )}
    </section>
  )
}
