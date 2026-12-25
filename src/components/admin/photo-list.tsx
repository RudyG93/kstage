'use client'

import { useState, useTransition } from 'react'
import Image from 'next/image'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { PortraitPick } from '@/lib/admin/portrait-picks'
import { faceCrop } from '@/lib/images/cloudinary'
import { getPortraitPicks } from '@/lib/members/actions'
import { PhotoPicker } from './photo-picker'

export interface PhotoItem {
  id: string
  name: string
  /** « aespa · photo choisie par toi ». */
  detail: string
  /** Sa page Kpop Wiki, pour ne pas le confondre avec un homonyme. */
  link?: string
  photo: string | null
  /** Pour un artiste : le groupe dont la chaîne officielle propose des images. */
  groupId?: string
}
type Saved = Promise<{ error: string } | { ok: true; photoUrl: string }>
interface Actions {
  /** Depuis une adresse. */
  onSave: (id: string, url: string) => Saved
  /** Depuis l'appareil, ou une vidéo officielle. */
  onUpload: (id: string, form: FormData) => Saved
}

/** Donner ou changer une image : la sienne, celle d'une vidéo officielle, ou une adresse. */
export function PhotoList({ items, ...actions }: { items: readonly PhotoItem[] } & Actions) {
  return (
    <ul className="bg-card divide-y overflow-hidden rounded-xl border">
      {items.map((item) => (
        <PhotoRow key={item.id} item={item} {...actions} />
      ))}
    </ul>
  )
}

function PhotoRow({ item, onSave, onUpload }: { item: PhotoItem } & Actions) {
  const [editing, setEditing] = useState(false)
  // Un groupe n'a pas de propositions : sa liste est vide d'emblée.
  const [picks, setPicks] = useState<PortraitPick[] | undefined>(item.groupId ? undefined : [])
  const [url, setUrl] = useState('')
  const [photo, setPhoto] = useState(item.photo)
  const [pending, startTransition] = useTransition()
  const clean = url.trim()

  const toggle = async () => {
    setEditing(!editing)
    if (editing || picks || !item.groupId) return
    const result = await getPortraitPicks(item.groupId).catch(() => ({ error: '' }))
    setPicks('picks' in result ? (result.picks[item.id] ?? []) : [])
  }
  const done = (photoUrl: string) => {
    setPhoto(photoUrl)
    setEditing(false)
  }

  const save = () =>
    startTransition(async () => {
      const result = await onSave(item.id, clean)
      if ('error' in result) return void toast.error(result.error)
      setUrl('')
      done(result.photoUrl)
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
          <span className="text-muted-foreground line-clamp-2 text-xs">{item.detail}</span>
          {item.link && (
            <a
              href={item.link}
              target="_blank"
              rel="noreferrer"
              className="text-primary inline-flex min-h-6 items-center text-xs font-medium hover:underline"
            >
              Voir sa fiche
            </a>
          )}
        </span>
        <Button type="button" size="sm" variant="outline" aria-expanded={editing} onClick={toggle}>
          {editing ? 'Fermer' : photo ? 'Changer' : 'Ajouter'}
        </Button>
      </div>
      {editing && (
        <div className="mt-3 space-y-3">
          <PhotoPicker
            name={item.name}
            picks={picks}
            hint={!!item.groupId}
            onSave={(form) => onUpload(item.id, form)}
            onSaved={done}
          />
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (clean) save()
            }}
          >
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="…ou colle l’adresse d’une image"
              aria-label={`Adresse de l’image de ${item.name}`}
              className="border-input bg-background focus-visible:ring-ring/50 h-10 min-w-0 flex-1 rounded-lg border px-2.5 text-base outline-none focus-visible:ring-2 md:text-sm"
            />
            <Button type="submit" size="sm" disabled={pending || !clean}>
              {pending ? 'Copie…' : 'Valider'}
            </Button>
          </form>
        </div>
      )}
    </li>
  )
}
