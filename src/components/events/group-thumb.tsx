import Image from 'next/image'
import { faceCrop } from '@/lib/images/cloudinary'

/** Vignette carrée d'un groupe (40 px) ; son initiale quand il n'a pas de photo. */
export function GroupThumb({ name, imageUrl }: { name: string; imageUrl: string | null }) {
  if (!imageUrl) {
    return (
      <span
        className="bg-hover text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-[7px] text-sm font-bold"
        aria-hidden
      >
        {name[0]}
      </span>
    )
  }
  return (
    <Image
      src={faceCrop(imageUrl, 80, 80)}
      alt=""
      width={40}
      height={40}
      unoptimized
      className="size-10 shrink-0 rounded-[7px] object-cover"
    />
  )
}
