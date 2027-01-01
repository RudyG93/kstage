import { Play } from 'lucide-react'
import Link from '@/components/ui/link'
import { dayMonthYear } from '@/lib/events/date'
import { artistOf } from '@/lib/events/listen'
import { displaySongTitle } from '@/lib/events/title'
import type { MvEvent } from '@/lib/events/queries'
import { cn } from '@/lib/utils'
import { Poster, videoPosterImage } from './poster'
import { useT } from '#i18n'

/** Le dernier clip, en affiche : ce qu'il y a à voir quand rien n'est annoncé. */
export function ClipPoster({
  mv,
  label,
  timeZone,
  size,
  priority,
}: {
  mv: MvEvent
  label: string
  timeZone: string
  size: 'hero' | 'feature'
  /** La plus grande image de la page : elle se charge en premier. */
  priority?: boolean
}) {
  const t = useT()
  return (
    <Poster
      image={videoPosterImage(mv.source_url)}
      colorHex={mv.groups?.color_hex ?? null}
      size={size}
      priority={priority}
    >
      <p className="text-sm font-semibold">
        {label}
        {/* Sur la page du groupe, seulement quand ce n'est pas lui qui chante. */}
        {(size === 'hero' || mv.singers) && ` · ${artistOf(mv)}`}
      </p>
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <h2
            className={cn(
              'font-heading line-clamp-3 font-extrabold tracking-[-0.03em] text-balance',
              size === 'hero' ? 'text-[clamp(40px,11vw,84px)]' : 'text-[clamp(28px,8vw,44px)]',
              'pb-[0.1em] leading-[0.95]',
            )}
          >
            <Link
              href={`/mv/${mv.slug}`}
              // Toute l'affiche est cliquable, sans imbriquer de lien.
              className="focus-visible:after:ring-ring/60 outline-none after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:ring-2 focus-visible:after:ring-inset"
            >
              {displaySongTitle(mv.title, mv.groups?.name)}
            </Link>
          </h2>
          <p className="text-muted-foreground text-sm">
            {t('Out {date}', { date: dayMonthYear(mv.start_at, t.locale, timeZone) })}
          </p>
        </div>
        <span
          className="bg-foreground text-page flex size-14 shrink-0 items-center justify-center rounded-full"
          aria-hidden
        >
          <Play className="ml-0.5 size-6 fill-current" />
        </span>
      </div>
    </Poster>
  )
}
