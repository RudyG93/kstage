'use client'

import { useState, useTransition } from 'react'
import Image from 'next/image'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { faceCrop } from '@/lib/images/cloudinary'

export interface PhotoItem {
  id: string
  name: string
  /** « aespa · photo choisie par toi ». */
  detail: string
  photo: string | null
}
type SavePhoto = (
  id: string,
  url: string,
) => Promise<{ error: string } | { ok: true; photoUrl: string }>

/** Donner ou changer une image : coller son adresse, elle est copiée sur KStage. */
export function PhotoList({ items, onSave }: { items: readonly PhotoItem[]; onSave: SavePhoto }) {
  return (
    <ul className="bg-card divide-y overflow-hidden rounded-xl border">
      {items.map((item) => (
        <PhotoRow key={item.id} item={item} onSave={onSave} />
      ))}
    </ul>
  )
}

function PhotoRow({ item, onSave }: { item: PhotoItem; onSave: SavePhoto }) {
  const [editing, setEditing] = useState(false)
  const [url, setUrl] = useState('')
  const [photo, setPhoto] = useState(item.photo)
  const [pending, startTransition] = useTransition()
  const clean = url.trim()

  const save = () =>
    startTransition(async () => {
      const result = await onSave(item.id, clean)
      if ('error' in result) return void toast.error(result.error)
      setPhoto(result.photoUrl)
      setUrl('')
      setEditing(false)
      toast.success(`Nouvelle image pour ${item.name}.`)
    })

  return (
    <li className="px-3 py-2.5">
      <div className="flex items-center gap-3">
        <span className="bg-muted relative size-12 shrink-0 overflow-hidden rounded-lg">
          {photo && (
            <Image
              src={faceCrop(photo, 96, 96)}
              alt=""
              fill
              unoptimized
              sizes="48px"
              className="object-cover"
            />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{item.name}</span>
          <span className="text-muted-foreground block truncate text-xs">{item.detail}</span>
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-expanded={editing}
          onClick={() => setEditing(!editing)}
        >
          {editing ? 'Fermer' : photo ? 'Changer' : 'Ajouter'}
        </Button>
      </div>
      {editing && (
        <form
          className="mt-2.5 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (clean) save()
          }}
        >
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://… (adresse de l’image)"
            aria-label={`Adresse de l’image de ${item.name}`}
            className="border-input bg-background focus-visible:ring-ring/50 h-10 min-w-0 flex-1 rounded-lg border px-2.5 text-base outline-none focus-visible:ring-2 md:text-sm"
          />
          <Button type="submit" size="sm" disabled={pending || !clean}>
            {pending ? 'Copie…' : 'Valider'}
          </Button>
        </form>
      )}
    </li>
  )
}
