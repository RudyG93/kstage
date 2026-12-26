'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { adminDate } from '@/lib/admin/format'
import type { TourWithoutTickets } from '@/lib/admin/tickets'
import { setTicketUrl } from '@/lib/events/actions'

/** Les tournées sans bouton « Billets ». Un lien collé vaut pour toutes ses dates. */
export function MissingTickets({ tours }: { tours: readonly TourWithoutTickets[] }) {
  return (
    <ul className="bg-card divide-y overflow-hidden rounded-xl border">
      {tours.map((tour) => (
        <TourRow key={tour.name} tour={tour} />
      ))}
    </ul>
  )
}

function TourRow({ tour }: { tour: TourWithoutTickets }) {
  const [url, setUrl] = useState('')
  const [pending, startTransition] = useTransition()

  const save = () =>
    startTransition(async () => {
      const result = await setTicketUrl(tour.eventIds, url)
      if ('error' in result) return void toast.error(result.error)
      toast.success('Bouton « Billets » en ligne.')
    })

  return (
    <li className="px-3 py-2.5">
      <p className="text-sm font-semibold">{tour.name}</p>
      <p className="text-muted-foreground text-xs">
        {adminDate(tour.firstDate)} · {tour.cities.join(', ')}
      </p>
      <form
        className="mt-1.5 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <input
          type="url"
          required
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://"
          aria-label={`Page des billets : ${tour.name}`}
          className="border-input bg-background focus-visible:ring-ring/50 h-10 min-w-0 flex-1 rounded-lg border px-2.5 text-base outline-none focus-visible:ring-2 md:text-sm"
        />
        <Button type="submit" size="sm" disabled={pending || url.trim() === ''}>
          Ajouter
        </Button>
      </form>
    </li>
  )
}
