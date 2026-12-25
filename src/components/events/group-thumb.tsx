import type { Route } from 'next'
import Image from 'next/image'
import Link from '@/components/ui/link'
import { faceCrop } from '@/lib/images/cloudinary'

/**
 * Vignette carrée d'un groupe (40 px) ; son initiale quand il n'a pas de photo.
 * `href` : là où la ligne entière n'est pas un lien. Le nom, à côté, mène au même
 * endroit : le clavier et les lecteurs d'écran ne s'y arrêtent qu'une fois.
 */
export function GroupThumb({
  name,
  imageUrl,
  href,
}: {
  name: string
  imageUrl: string | null
  href?: string
}) {
  if (href) {
    return (
      <Link href={href as Route} aria-hidden tabIndex={-1} className="shrink-0 hover:opacity-80">
        <GroupThumb name={name} imageUrl={imageUrl} />
      </Link>
    )
  }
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
