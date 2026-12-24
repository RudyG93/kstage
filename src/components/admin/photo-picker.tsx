'use client'

import { useRef, useState } from 'react'
import Image from 'next/image'
import { ImagePlusIcon } from 'lucide-react'
import { toast } from 'sonner'
import { pickImages, type PortraitPick } from '@/lib/admin/portrait-picks'
import { PhotoCropper, type PhotoSource } from './photo-cropper'

export type SaveUpload = (
  form: FormData,
) => Promise<{ error: string } | { ok: true; photoUrl: string }>

/**
 * Une photo de l'appareil, ou une image d'une vidéo officielle : on touche, on
 * cadre, c'est en ligne. `picks` : `undefined` tant que YouTube cherche.
 */
export function PhotoPicker({
  name,
  picks,
  hint = true,
  onSave,
  onSaved,
}: {
  name: string
  picks: readonly PortraitPick[] | undefined
  /** Dire qu'aucune vidéo ne le nomme ; sans objet pour un groupe. */
  hint?: boolean
  onSave: SaveUpload
  onSaved: (photoUrl: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [chosen, setChosen] = useState<{ source: PhotoSource; videoId?: string } | null>(null)

  const save = async (photo: Blob) => {
    const form = new FormData()
    form.append('photo', new File([photo], 'portrait.jpg', { type: 'image/jpeg' }))
    if (chosen?.videoId) form.append('video', chosen.videoId)
    const result = await onSave(form)
    if ('error' in result) return result
    toast.success(`Nouvelle image pour ${name}.`)
    onSaved(result.photoUrl)
    return { ok: true as const }
  }

  return (
    <div className="-mx-3 flex snap-x scroll-px-3 gap-2 overflow-x-auto px-3 pb-1">
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:ring-ring/50 flex h-20 w-24 shrink-0 snap-start flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed text-xs font-medium transition-colors outline-none focus-visible:ring-2"
      >
        <ImagePlusIcon className="size-5" aria-hidden />
        Ma photo
      </button>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        aria-label={`Envoyer une photo de ${name}`}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) setChosen({ source: { file } })
          e.target.value = ''
        }}
      />
      {picks === undefined &&
        [0, 1, 2].map((i) => (
          <span key={i} className="bg-muted h-20 w-36 shrink-0 animate-pulse rounded-lg" />
        ))}
      {picks?.map((pick, i) => {
        const { small, large } = pickImages(pick)
        return (
          <button
            key={`${pick.videoId}-${pick.frame}`}
            type="button"
            aria-label={`Image ${i + 1} : ${pick.title}`}
            onClick={() =>
              setChosen({
                videoId: pick.videoId,
                source: {
                  urls: large,
                  title: pick.title,
                  href: `https://www.youtube.com/watch?v=${pick.videoId}`,
                },
              })
            }
            className="bg-muted focus-visible:ring-ring/50 relative h-20 w-36 shrink-0 snap-start overflow-hidden rounded-lg outline-none hover:opacity-85 focus-visible:ring-2"
          >
            <Image src={small} alt="" fill unoptimized sizes="144px" className="object-cover" />
          </button>
        )
      })}
      {hint && picks?.length === 0 && (
        <p className="text-muted-foreground flex min-w-40 items-center text-xs">
          Aucune vidéo à son nom sur la chaîne du groupe.
        </p>
      )}
      {chosen && (
        <PhotoCropper
          name={name}
          source={chosen.source}
          onSave={save}
          onClose={() => setChosen(null)}
        />
      )}
    </div>
  )
}
