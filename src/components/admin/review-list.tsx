'use client'

import { useState } from 'react'
import { ExternalLinkIcon, LoaderIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { QueueRow } from '@/lib/debuts/queue'
import { cn } from '@/lib/utils'

/** `error` : la ligne reste. Sinon elle s'en va, avec `note` pour dire pourquoi. */
export interface ReviewResult {
  error?: string
  note?: string
}
type Decide = (id: string) => Promise<ReviewResult>

const SHOWN = 8

/**
 * Une file à trier : ajouter à KStage, ou écarter. Une ligne décidée disparaît.
 *
 * Plusieurs à la fois : elles partent l'une après l'autre, chacune avec son
 * résultat. Ajouter prend 10 à 25 secondes (page Fandom, membres, photos, chaîne
 * YouTube) ; fermer la page laisse simplement les suivantes dans la file.
 */
export function ReviewList({
  rows: initial,
  onAdd,
  onDismiss,
  onRestore,
}: {
  rows: readonly QueueRow[]
  onAdd: Decide
  onDismiss: Decide
  onRestore: Decide
}) {
  const [rows, setRows] = useState(initial)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [running, setRunning] = useState<{ id: string; adding: boolean } | null>(null)
  const [showAll, setShowAll] = useState(false)

  /** Écarter se défait d'un clic : la ligne revient en tête. */
  function dismissed(row: QueueRow) {
    toast(`${row.name} est écarté.`, {
      action: {
        label: 'Annuler',
        onClick: async () => {
          const { error } = await onRestore(row.id)
          if (error) toast.error(`${row.name} : ${error}`)
          else setRows((current) => [row, ...current])
        },
      },
    })
  }

  async function run(ids: readonly string[], adding: boolean) {
    for (const id of ids) {
      setRunning({ id, adding })
      const row = rows.find((row) => row.id === id)
      if (!row) continue
      const { name } = row
      const result = await (adding ? onAdd : onDismiss)(id).catch(() => ({
        error: 'pas de réponse, recharge la page',
        note: undefined,
      }))
      if (result.error) toast.error(`${name} : ${result.error}`)
      else {
        setRows((current) => current.filter((row) => row.id !== id))
        if (result.note) toast(`${name} : ${result.note}`)
        else if (adding) toast.success(`${name} est sur KStage. Ses clips arrivent.`)
        else dismissed(row)
      }
      setSelected((current) => new Set([...current].filter((other) => other !== id)))
    }
    setRunning(null)
  }

  const shown = showAll ? rows : rows.slice(0, SHOWN)
  if (rows.length === 0) return <p className="text-muted-foreground text-sm">Tout est trié.</p>

  return (
    <div className="bg-card overflow-clip rounded-xl border">
      <ul className="divide-y">
        {shown.map((row) => {
          const busy = running?.id === row.id
          return (
            <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
              <label className="flex min-w-0 flex-1 basis-52 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={selected.has(row.id)}
                  disabled={running !== null}
                  onChange={(e) =>
                    setSelected((current) => {
                      const next = new Set(current)
                      if (e.target.checked) next.add(row.id)
                      else next.delete(row.id)
                      return next
                    })
                  }
                  className="accent-primary size-4 shrink-0"
                />
                <span className="min-w-0 text-sm font-semibold break-words">
                  {row.name}
                  <span className="text-muted-foreground block text-xs font-normal">
                    {row.facts}
                  </span>
                </span>
              </label>
              <span className="ml-auto flex items-center gap-1">
                {row.link && (
                  <a
                    href={row.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Fiche de ${row.name} (autre site)`}
                    className="text-muted-foreground hover:text-foreground p-2"
                  >
                    <ExternalLinkIcon className="size-4" aria-hidden />
                  </a>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={running !== null}
                  onClick={() => run([row.id], false)}
                >
                  Écarter
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={running !== null}
                  onClick={() => run([row.id], true)}
                  className="min-w-20"
                >
                  {busy ? (
                    <LoaderIcon className="size-4 animate-spin" aria-label="En cours" />
                  ) : (
                    'Ajouter'
                  )}
                </Button>
              </span>
            </li>
          )
        })}
      </ul>

      {!showAll && rows.length > SHOWN && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="hover:bg-hover text-muted-foreground min-h-11 w-full cursor-pointer border-t text-sm font-medium transition-colors"
        >
          Voir les {rows.length - SHOWN} autres
        </button>
      )}

      <div
        className={cn(
          'bg-secondary sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] flex items-center gap-2 border-t px-3 py-2 md:bottom-0',
          selected.size === 0 && 'hidden',
        )}
      >
        <span className="mr-auto text-sm font-medium" aria-live="polite">
          {running
            ? `${running.adding ? 'Ajout' : 'Tri'} en cours, encore ${selected.size}…`
            : `${selected.size} sélectionné${selected.size > 1 ? 's' : ''}`}
        </span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={running !== null}
          onClick={() => run([...selected], false)}
        >
          Écarter
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={running !== null}
          onClick={() => run([...selected], true)}
        >
          Ajouter
        </Button>
      </div>
    </div>
  )
}
