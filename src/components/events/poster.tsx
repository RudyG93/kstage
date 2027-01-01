import type { ReactNode } from 'react'
import { HeroBackdrop } from '@/components/home/hero-backdrop'
import { extractYouTubeId } from '@/lib/events/youtube-id'
import { cn } from '@/lib/utils'

export interface PosterImage {
  src: string
  /** Repli quand `src` n'existe pas : la grande miniature YouTube manque parfois. */
  fallbackSrc?: string
}

/** La plus grande image d'une vidéo YouTube, et celle qui existe toujours. */
export function videoPosterImage(url: string | null | undefined): PosterImage | null {
  const id = url ? extractYouTubeId(url) : null
  if (!id) return null
  return {
    src: `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
    fallbackSrc: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  }
}

/**
 * Une affiche : l'image pleine largeur, le texte posé en bas. Toujours sombre,
 * même en thème clair (`dark` redéfinit les couleurs à l'intérieur) : c'est ce qui
 * garde le texte lisible sur n'importe quelle photo.
 */
export function Poster({
  image,
  colorHex,
  size,
  priority = size === 'hero',
  children,
}: {
  image: PosterImage | null
  colorHex: string | null
  /** `hero` : l'accueil. `feature` : en tête de la page d'un groupe. */
  size: 'hero' | 'feature'
  priority?: boolean
  children: ReactNode
}) {
  const accent = colorHex ?? 'var(--primary)'
  return (
    <section
      className={cn(
        'dark bg-page text-foreground relative isolate flex flex-col justify-end overflow-hidden md:rounded-xl',
        size === 'hero' ? 'min-h-[min(118vw,480px)] md:min-h-[440px]' : 'min-h-[260px] rounded-xl',
      )}
      style={
        image
          ? undefined
          : {
              backgroundImage: `linear-gradient(150deg, color-mix(in srgb, ${accent} 70%, var(--page)), var(--page) 80%)`,
            }
      }
    >
      {image && (
        <div className="absolute inset-0 -z-10" aria-hidden>
          <HeroBackdrop
            key={image.src}
            {...image}
            priority={priority}
            sizes={
              size === 'hero'
                ? '(min-width: 1152px) 1152px, 100vw'
                : '(min-width: 768px) 672px, 100vw'
            }
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(to top, var(--page) 4%, color-mix(in srgb, var(--page) 86%, transparent) 34%, color-mix(in srgb, var(--page) 30%, transparent) 62%, transparent 82%)',
            }}
          />
        </div>
      )}
      <div className="motion-safe:animate-in motion-safe:slide-in-from-bottom-3 space-y-3 p-4 pt-24 duration-500 md:p-7">
        {children}
      </div>
      {/* La couleur du groupe, en pied d'affiche. */}
      <span className="h-1 w-full" style={{ backgroundColor: accent }} aria-hidden />
    </section>
  )
}
