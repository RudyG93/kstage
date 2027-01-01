'use client'

import { useState, useTransition } from 'react'
import { Slider } from '@base-ui/react/slider'
import { toast } from 'sonner'
import { AuthLink } from '@/components/auth/auth-link'
import { rateEvent } from '@/lib/events/rating-actions'
import { reachable } from '@/lib/reachable'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

interface Props {
  eventId: string
  slug: string
  initialScore: number | null
  isAuthed: boolean
}

/**
 * YOUR RATING : slider 0-10 pas 0.5 — track 6px, fill gradient
 * primary→teal, thumb 16px — + bouton SAVE explicite (fini le save-on-release).
 */
export function RatingSlider({ eventId, slug, initialScore, isAuthed }: Props) {
  const t = useT()
  const [value, setValue] = useState<number>(initialScore ?? 5)
  const [savedScore, setSavedScore] = useState<number | null>(initialScore)
  // Sans note initiale, le 5.0 par défaut n'est PAS une intention : Save reste
  // désactivé tant que l'user n'a pas touché le slider.
  const [touched, setTouched] = useState(false)
  const [pending, startTransition] = useTransition()
  const dirty = (touched || savedScore !== null) && value !== savedScore

  function save() {
    startTransition(async () => {
      const fd = new FormData()
      fd.set('eventId', eventId)
      fd.set('slug', slug)
      fd.set('score', String(value))
      const res = await reachable(rateEvent)(null, fd)
      if (res && 'error' in res) toast.error(t(res.error))
      else {
        setSavedScore(value)
        toast.success(t('Rating saved'))
      }
    })
  }

  if (!isAuthed) {
    return (
      <p className="text-muted-foreground text-sm">
        <AuthLink href="/login" className="text-primary underline underline-offset-2">
          {t('Sign in')}
        </AuthLink>{' '}
        {t('to rate this drop.')}
      </p>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <span className="label-data">{t('Your rating')}</span>
        <span
          className={cn(
            'tabular text-base font-bold',
            savedScore !== null || dirty ? 'text-primary' : 'text-muted-foreground/50',
          )}
        >
          {value.toFixed(1)}
        </span>
      </div>

      <Slider.Root
        value={value}
        min={0}
        max={10}
        step={0.5}
        disabled={pending}
        onValueChange={(v) => {
          setTouched(true)
          setValue(Array.isArray(v) ? (v[0] ?? 0) : v)
        }}
        aria-label={t('Your rating from 0 to 10')}
      >
        <Slider.Control className="flex h-6 w-full items-center">
          <Slider.Track className="bg-foreground/9 relative h-[6px] w-full rounded-full">
            <Slider.Indicator className="bg-primary rounded-full" />
            <Slider.Thumb className="bg-foreground focus-visible:ring-ring/60 size-4 rounded-full shadow-sm outline-none focus-visible:ring-2" />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>

      <div className="flex items-center justify-between">
        <span className="tabular text-muted-foreground text-[11px]">{t('0 — 10 · step 0.5')}</span>
        <button
          type="button"
          onClick={save}
          disabled={pending || !dirty}
          className="label-data-inline bg-primary text-primary-foreground focus-visible:ring-ring/50 rounded-sm px-3 py-1.5 text-xs transition-opacity outline-none focus-visible:ring-2 disabled:opacity-40"
        >
          {pending ? t('Saving…') : savedScore !== null && !dirty ? t('Saved') : t('Save')}
        </button>
      </div>
    </div>
  )
}
