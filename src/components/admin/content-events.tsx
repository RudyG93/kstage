'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { AdminEvent, EventType } from '@/lib/admin/content'
import { adminDate } from '@/lib/admin/format'
import { setEventHidden, updateEventTitle } from '@/lib/events/actions'
import { cn } from '@/lib/utils'

const TYPES: Record<EventType, string> = {
  mv: 'Clip',
  release: 'Sortie',
  music_show: 'Émission',
  concert: 'Concert',
  live: 'Live',
  anniversary: 'Anniversaire',
  other: 'Autre',
}

/** Corriger un titre, ou masquer un faux événement. Masquer se défait d'un clic. */
export function ContentEvents({ events }: { events: readonly AdminEvent[] }) {
  return (
    <ul className="bg-card divide-y overflow-hidden rounded-xl border">
      {events.map((event) => (
        <EventRow key={event.id} event={event} />
      ))}
    </ul>
  )
}

function EventRow({ event }: { event: AdminEvent }) {
  const [saved, setSaved] = useState(event.title)
  const [title, setTitle] = useState(event.title)
  const [hidden, setHidden] = useState(event.hidden)
  const [pending, startTransition] = useTransition()
  const clean = title.trim()
  const changed = clean !== saved && clean !== ''

  const save = () =>
    startTransition(async () => {
      const result = await updateEventTitle(event.id, clean)
      if ('error' in result) return void toast.error(result.error)
      setSaved(clean)
      toast.success('Titre corrigé.')
    })

  const toggle = () =>
    startTransition(async () => {
      const result = await setEventHidden(event.id, !hidden)
      if ('error' in result) return void toast.error(result.error)
      setHidden(!hidden)
      toast.success(hidden ? 'De retour sur le site.' : 'Masqué du site.')
    })

  return (
    <li className="px-3 py-2.5">
      <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
        <span className="font-semibold">{TYPES[event.type]}</span>
        <span className="tabular shrink-0">· {adminDate(event.start_at)}</span>
        <span className="truncate">· {event.group}</span>
        {hidden && <span className="text-destructive ml-auto font-semibold">Masqué</span>}
      </p>
      <form
        className="mt-1.5 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (changed) save()
        }}
      >
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label={`Titre : ${saved}`}
          className={cn(
            'border-input bg-background focus-visible:ring-ring/50 h-10 min-w-0 flex-1 rounded-lg border px-2.5 text-base outline-none focus-visible:ring-2 md:text-sm',
            hidden && 'text-muted-foreground line-through',
          )}
        />
        {changed ? (
          <Button type="submit" size="sm" disabled={pending}>
            Corriger
          </Button>
        ) : (
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={toggle}>
            {hidden ? 'Remettre' : 'Masquer'}
          </Button>
        )}
      </form>
    </li>
  )
}
