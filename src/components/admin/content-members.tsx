'use client'

import { useState, useTransition } from 'react'
import Image from 'next/image'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { AdminMember } from '@/lib/admin/content'
import { faceCrop } from '@/lib/images/cloudinary'
import { setMemberPhoto } from '@/lib/members/actions'

/** Changer la photo d'un artiste : coller l'adresse d'une image, elle est copiée sur KStage. */
export function ContentMembers({ members }: { members: readonly AdminMember[] }) {
  return (
    <ul className="bg-card divide-y overflow-hidden rounded-xl border">
      {members.map((member) => (
        <MemberRow key={member.id} member={member} />
      ))}
    </ul>
  )
}

function MemberRow({ member }: { member: AdminMember }) {
  const [editing, setEditing] = useState(false)
  const [url, setUrl] = useState('')
  const [photo, setPhoto] = useState(member.photo)
  const [manual, setManual] = useState(member.manual)
  const [pending, startTransition] = useTransition()
  const clean = url.trim()

  const save = () =>
    startTransition(async () => {
      const result = await setMemberPhoto(member.id, clean)
      if ('error' in result) return void toast.error(result.error)
      setPhoto(result.photoUrl)
      setManual(true)
      setUrl('')
      setEditing(false)
      toast.success(`Nouvelle photo pour ${member.name}.`)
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
          <span className="block truncate text-sm font-semibold">{member.name}</span>
          <span className="text-muted-foreground block truncate text-xs">
            {member.group}
            {!photo && ' · sans photo'}
            {manual && ' · photo choisie par toi'}
          </span>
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
            aria-label={`Adresse de la photo de ${member.name}`}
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
