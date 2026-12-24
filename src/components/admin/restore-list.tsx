'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { QueueRow } from '@/lib/debuts/queue'
import type { ReviewResult } from './review-list'

/** Les écartés, avec de quoi changer d'avis. */
export function RestoreList({
  rows,
  onRestore,
}: {
  rows: readonly QueueRow[]
  onRestore: (id: string) => Promise<ReviewResult>
}) {
  return (
    <ul className="divide-y rounded-xl border">
      {rows.map((row) => (
        <RestoreRow key={row.id} row={row} onRestore={onRestore} />
      ))}
    </ul>
  )
}

function RestoreRow({
  row,
  onRestore,
}: {
  row: QueueRow
  onRestore: (id: string) => Promise<ReviewResult>
}) {
  const [gone, setGone] = useState(false)
  const [pending, startTransition] = useTransition()
  if (gone) return null

  const restore = () =>
    startTransition(async () => {
      const { error } = await onRestore(row.id)
      if (error) return void toast.error(`${row.name} : ${error}`)
      setGone(true)
      toast.success(`${row.name} est de retour dans la file.`)
    })

  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <span className="min-w-0 flex-1 text-sm font-semibold break-words">
        {row.name}
        <span className="text-muted-foreground block text-xs font-normal">{row.facts}</span>
      </span>
      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={restore}>
        Remettre
      </Button>
    </li>
  )
}
