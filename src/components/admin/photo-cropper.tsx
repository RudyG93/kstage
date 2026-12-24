'use client'

import { useEffect, useState, type ComponentType } from 'react'
import dynamic from 'next/dynamic'
import type { Area, CropperProps } from 'react-easy-crop'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { cloudinaryProxy } from '@/lib/images/cloudinary'
import { downscaleToObjectURL, getCroppedBlob } from '@/lib/profiles/crop-image'

// Chargée à l'ouverture. `dynamic` perd les réglages par défaut : d'où ce type.
const Cropper = dynamic(() => import('react-easy-crop'), {
  ssr: false,
}) as ComponentType<Partial<CropperProps> & { image: string }>

const SIDE = 800

/** Un fichier du téléphone, ou les adresses d'une image : la première qui répond. */
export type PhotoSource = { file: File } | { urls: string[]; title: string; href: string }

/** Cadrer le visage dans un carré, puis enregistrer. Se monte quand une image est choisie. */
export function PhotoCropper({
  name,
  source,
  onSave,
  onClose,
}: {
  name: string
  source: PhotoSource
  onSave: (photo: Blob) => Promise<{ error: string } | { ok: true }>
  onClose: () => void
}) {
  const [image, setImage] = useState<string | null>(null)
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [area, setArea] = useState<Area | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let current = true
    const opening = open(source)
    opening.then(
      (url) => current && setImage(url),
      () => current && setError('Cette image ne s’ouvre pas. Choisis-en une autre.'),
    )
    return () => {
      current = false
      // Une photo du téléphone occupe la mémoire tant qu'on ne la rend pas.
      opening.then((url) => url.startsWith('blob:') && URL.revokeObjectURL(url)).catch(() => {})
    }
  }, [source])

  const save = async () => {
    if (!image || !area) return
    setSaving(true)
    setError(null)
    try {
      const side = Math.min(SIDE, Math.round(area.width))
      const result = await onSave(await getCroppedBlob(image, area, side, side))
      if ('ok' in result) return onClose()
      setError(result.error)
    } catch {
      setError('L’image n’a pas pu être envoyée. Réessaie.')
    }
    setSaving(false)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent>
        <DialogTitle>Portrait de {name}</DialogTitle>
        {'title' in source && (
          <a
            href={source.href}
            target="_blank"
            rel="noreferrer"
            className="text-muted-foreground hover:text-foreground mt-1 line-clamp-2 block text-xs underline underline-offset-2"
          >
            {source.title}
          </a>
        )}
        <div className="bg-muted relative mt-4 aspect-square w-full overflow-hidden rounded-xl">
          {image && (
            <Cropper
              image={image}
              crop={crop}
              zoom={zoom}
              maxZoom={5}
              aspect={1}
              showGrid={false}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(_, pixels) => setArea(pixels)}
            />
          )}
          {!image && !error && (
            <p className="text-muted-foreground flex size-full items-center justify-center text-sm">
              Ouverture…
            </p>
          )}
        </div>
        <label className="text-muted-foreground mt-4 flex min-h-11 items-center gap-3 text-xs">
          Zoom
          <input
            type="range"
            min={1}
            max={5}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="accent-primary flex-1"
          />
        </label>
        {error && (
          <p role="alert" className="text-destructive mt-2 text-sm">
            {error}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
            Annuler
          </Button>
          <Button type="button" onClick={save} disabled={saving || !area}>
            {saving ? 'Envoi…' : 'Enregistrer'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

async function open(source: PhotoSource): Promise<string> {
  if ('file' in source) return downscaleToObjectURL(source.file, 2048)
  for (const url of source.urls) {
    // Par Cloudinary : sans lui, le navigateur interdit de découper l'image d'un autre site.
    const image = cloudinaryProxy(url, 1280)
    if (await loads(image)) return image
  }
  throw new Error('no image')
}

function loads(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.addEventListener('load', () => resolve(true))
    image.addEventListener('error', () => resolve(false))
    image.src = src
  })
}
