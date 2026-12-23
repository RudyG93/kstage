'use client'

import { useState } from 'react'
import { EyeIcon, EyeOffIcon } from 'lucide-react'
import { inputClass } from '@/components/ui/form'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

/**
 * Champ mot de passe avec un œil pour le relire. C'est lui qui évite les fautes
 * de frappe : pas de second champ « confirm » à remplir à l'aveugle.
 */
export function PasswordInput({
  id,
  name,
  autoComplete,
  required,
  minLength,
}: {
  id: string
  name: string
  autoComplete: string
  required?: boolean
  minLength?: number
}) {
  const t = useT()
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        className={cn(inputClass, 'pr-9')}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? t('Hide password') : t('Show password')}
        aria-pressed={visible}
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-r-lg outline-none focus-visible:ring-3"
      >
        {visible ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
      </button>
    </div>
  )
}
