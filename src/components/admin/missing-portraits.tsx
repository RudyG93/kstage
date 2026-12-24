'use client'

import { useState } from 'react'
import Image from 'next/image'
import { ChevronRightIcon, HeartIcon } from 'lucide-react'
import type { PortraitPick } from '@/lib/admin/portrait-picks'
import type { MissingGroup } from '@/lib/admin/portraits'
import { faceCrop } from '@/lib/images/cloudinary'
import { getPortraitPicks, uploadMemberPhoto } from '@/lib/members/actions'
import { PhotoPicker } from './photo-picker'

/** Les artistes sans portrait. Les images d'un groupe se cherchent quand on l'ouvre. */
export function MissingPortraits(props: { groups: readonly MissingGroup[] }) {
  // Figée à l'ouverture : chaque enregistrement relit la page, et l'artiste servi
  // disparaîtrait sous le doigt avant qu'on ait vu son portrait.
  const [groups] = useState(props.groups)
  return (
    <ul className="bg-card divide-y overflow-hidden rounded-xl border">
      {groups.map((group) => (
        <li key={group.id}>
          <Group group={group} />
        </li>
      ))}
    </ul>
  )
}

function Group({ group }: { group: MissingGroup }) {
  const [open, setOpen] = useState(false)
  const [picks, setPicks] = useState<Record<string, PortraitPick[]>>()
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<Record<string, string>>({})
  const left = group.members.length - Object.keys(saved).length

  const toggle = async () => {
    setOpen(!open)
    if (open || picks) return
    const result = await getPortraitPicks(group.id).catch(() => ({
      error: 'La recherche a échoué. Tu peux envoyer une photo.',
    }))
    if ('error' in result) setProblem(result.error)
    setPicks('picks' in result ? result.picks : {})
  }

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="hover:bg-hover focus-visible:ring-ring/50 flex min-h-12 w-full items-center gap-2 px-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset"
      >
        <ChevronRightIcon
          className={`text-muted-foreground size-4 shrink-0 transition-transform ${open ? 'rotate-90' : ''}`}
          aria-hidden
        />
        <span className="min-w-0 truncate font-semibold">{group.name}</span>
        {group.followed && (
          <HeartIcon className="text-primary size-3.5 shrink-0 fill-current" aria-label="Suivi" />
        )}
        <span className="tabular text-muted-foreground ml-auto shrink-0 text-xs">
          {left > 0 ? `${left} sans portrait` : 'Terminé'}
        </span>
      </button>
      {open && (
        <div className="space-y-4 px-3 pt-1 pb-4">
          {problem && <p className="text-muted-foreground text-xs">{problem}</p>}
          {group.members.map((member) => (
            <div key={member.id}>
              <p className="mb-1.5 flex items-center gap-2 text-sm font-medium">
                {saved[member.id] && (
                  <span className="bg-muted relative size-8 overflow-hidden rounded-md">
                    <Image
                      src={faceCrop(saved[member.id], 64, 64)}
                      alt=""
                      fill
                      unoptimized
                      className="object-cover"
                    />
                  </span>
                )}
                {member.name}
                {saved[member.id] && (
                  <span className="text-muted-foreground text-xs font-normal">En ligne</span>
                )}
              </p>
              <PhotoPicker
                name={member.name}
                picks={picks ? (picks[member.id] ?? []) : undefined}
                onSave={(form) => uploadMemberPhoto(member.id, form)}
                onSaved={(url) => setSaved((all) => ({ ...all, [member.id]: url }))}
              />
            </div>
          ))}
        </div>
      )}
    </>
  )
}
