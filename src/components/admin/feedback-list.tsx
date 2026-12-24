'use client'

import { useState, useTransition } from 'react'
import type { Route } from 'next'
import { toast } from 'sonner'
import Link from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import { adminDate } from '@/lib/admin/format'
import { markFeedbackRead } from '@/lib/feedback/actions'
import type { FeedbackRow } from '@/lib/feedback/queue'

const KINDS: Record<string, string> = { data: 'Info fausse', bug: 'Bug', idea: 'Idée' }

/** Les avis à traiter. « C'est fait » les range ; rien n'est effacé. */
export function FeedbackList({ items }: { items: readonly FeedbackRow[] }) {
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <FeedbackItem key={item.id} item={item} />
      ))}
    </ul>
  )
}

function FeedbackItem({ item }: { item: FeedbackRow }) {
  const [gone, setGone] = useState(false)
  const [pending, startTransition] = useTransition()
  if (gone) return null

  const done = () =>
    startTransition(async () => {
      const result = await markFeedbackRead(item.id)
      if (result.error) toast.error(result.error)
      else setGone(true)
    })

  return (
    <li className="bg-card rounded-xl border p-4">
      <FeedbackText item={item} />
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="mt-3"
        disabled={pending}
        onClick={done}
      >
        C’est fait
      </Button>
    </li>
  )
}

export function FeedbackText({ item }: { item: FeedbackRow }) {
  // Une adresse envoyée par un visiteur : seulement un chemin du site.
  const page = item.page && /^\/(?!\/)/.test(item.page) ? item.page : null
  return (
    <>
      <p className="text-muted-foreground flex flex-wrap gap-x-1.5 text-xs">
        <span className="text-foreground font-semibold">{KINDS[item.kind] ?? item.kind}</span>
        <span>· {item.username ?? 'Sans compte'}</span>
        <span>· {adminDate(item.created_at)}</span>
        {page && (
          <Link href={page as Route} className="text-primary max-w-full truncate hover:underline">
            {page}
          </Link>
        )}
      </p>
      <p className="mt-1.5 text-sm break-words whitespace-pre-wrap">{item.body}</p>
    </>
  )
}
