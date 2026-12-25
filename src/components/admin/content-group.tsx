'use client'

import { useState, useTransition } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import Link from '@/components/ui/link'
import { Button } from '@/components/ui/button'
import type { AdminGroup } from '@/lib/admin/content'
import { resetGroupBanner } from '@/lib/groups/banner-actions'
import { setProminence, type ProminenceChoice } from '@/lib/groups/prominence-actions'
import { faceCrop } from '@/lib/images/cloudinary'
import { BannerCropper } from './banner-cropper'

/** Un groupe : son bandeau, et sa place dans les listes générales. */
export function ContentGroup({ group }: { group: AdminGroup }) {
  const router = useRouter()
  const [banner, setBanner] = useState(group.banner_url)
  const [pending, startTransition] = useTransition()
  const preview = banner ?? (group.image_url ? faceCrop(group.image_url, 1600, 200) : null)

  const place = (choice: ProminenceChoice) =>
    startTransition(async () => {
      const result = await setProminence(group.id, choice)
      if ('error' in result) return void toast.error(result.error)
      toast.success(choice === 'auto' ? 'Le robot décide.' : 'C’est noté.')
      router.refresh()
    })

  const reset = () =>
    startTransition(async () => {
      const result = await resetGroupBanner(group.id)
      if ('error' in result) return void toast.error(result.error)
      setBanner(null)
      toast.success('Cadrage automatique rétabli.')
      router.refresh()
    })

  return (
    <div className="bg-card overflow-hidden rounded-xl border">
      <div className="bg-muted relative aspect-[8/1] w-full">
        {preview && <Image src={preview} alt="" fill unoptimized className="object-cover" />}
      </div>
      <div className="flex flex-wrap items-center gap-2 p-3">
        <Link
          href={`/groups/${group.slug}`}
          className="mr-auto min-w-0 truncate text-sm font-semibold hover:underline"
        >
          {group.name}
        </Link>
        <select
          aria-label={`Place de ${group.name} dans les listes`}
          value={group.discreet_locked ? (group.discreet ? 'discreet' : 'front') : 'auto'}
          onChange={(e) => place(e.target.value as ProminenceChoice)}
          disabled={pending}
          className="border-input bg-background h-9 rounded-lg border px-2 text-base md:text-sm"
        >
          <option value="auto">Auto : {group.discreet ? 'discret' : 'premier plan'}</option>
          <option value="front">Premier plan</option>
          <option value="discreet">Discret</option>
        </select>
        {banner && (
          <Button type="button" variant="ghost" size="sm" onClick={reset} disabled={pending}>
            Cadrage auto
          </Button>
        )}
        {group.image_url && (
          <BannerCropper
            groupId={group.id}
            name={group.name}
            sourceUrl={group.image_url}
            onDone={setBanner}
          />
        )}
      </div>
    </div>
  )
}
