import type { ReactNode } from 'react'
import type { Route } from 'next'
import Image from 'next/image'
import Link from '@/components/ui/link'
import { faceCrop, thumbnail } from '@/lib/images/cloudinary'

/**
 * La tête d'une page d'artiste : un grand portrait et son nom, son groupe à un
 * clic. Derrière, la couleur du groupe et la photo très floue.
 */
export function MemberHero({
  name,
  photo,
  color,
  group,
  status,
  actions,
}: {
  name: string
  photo: string | null
  color: string
  group: { name: string; href: Route; image: string | null } | null
  status?: string | null
  actions?: ReactNode
}) {
  return (
    <header className="relative isolate overflow-hidden rounded-2xl border">
      <div
        className="absolute inset-0 -z-10 opacity-25"
        style={{ background: `linear-gradient(120deg, ${color}, transparent 70%)` }}
        aria-hidden
      />
      <div className="flex flex-col sm:flex-row sm:items-end">
        <div className="bg-muted relative aspect-square w-full shrink-0 overflow-hidden sm:aspect-[4/5] sm:w-60">
          {photo ? (
            <Image
              src={faceCrop(photo, 800, 800)}
              alt={name}
              fill
              unoptimized
              priority
              sizes="(min-width: 640px) 240px, 100vw"
              className="object-cover"
            />
          ) : (
            <span
              className="font-heading flex size-full items-center justify-center text-8xl font-extrabold text-white/80"
              style={{ background: `linear-gradient(135deg, ${color}, ${color}55)` }}
              aria-hidden
            >
              {name[0]}
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-start gap-3 p-4 sm:p-6">
          {group && (
            <Link
              href={group.href}
              className="bg-card/80 hover:bg-hover focus-visible:ring-ring/50 inline-flex min-h-9 max-w-full items-center gap-2 rounded-full border py-1 pr-3.5 pl-1 text-sm font-semibold transition-colors outline-none focus-visible:ring-2"
            >
              {group.image && (
                <Image
                  src={thumbnail(group.image)}
                  alt=""
                  width={28}
                  height={28}
                  unoptimized
                  className="size-7 rounded-full object-cover"
                />
              )}
              <span className={group.image ? 'truncate' : 'truncate pl-2.5'}>{group.name}</span>
            </Link>
          )}
          <div className="max-w-full">
            <h1 className="font-heading text-[clamp(40px,12vw,64px)] leading-[0.95] font-extrabold tracking-[-0.03em] break-words">
              {name}
            </h1>
            {status && <p className="text-muted-foreground mt-2 text-sm">{status}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      </div>
    </header>
  )
}
