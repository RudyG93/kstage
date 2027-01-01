import type { ReactNode } from 'react'
import Image from 'next/image'

// Bannière Data Desk 210px : image (fallback gradient color_hex 150deg
// + monogramme géant), boutons back/share flottants, tags + nom 30/800 + méta,
// slot follow (pilule).
export function ArtistHero({
  name,
  image,
  colorHex,
  tags,
  meta,
  follow,
}: {
  name: string
  image: string | null
  colorHex?: string | null
  tags?: ReactNode
  // string OU noeud (la page groupe streame la meta complete dans un Suspense).
  meta?: ReactNode
  follow?: ReactNode
}) {
  return (
    <div className="relative h-[210px] overflow-hidden md:rounded-xl">
      {image ? (
        <Image
          src={image}
          alt=""
          aria-hidden
          fill
          unoptimized
          // Bannière = élément LCP des pages groupe/artiste (above the fold) :
          // priority désactive le lazy-load par défaut de next/image.
          priority
          sizes="(min-width: 768px) 672px, 100vw"
          className="object-cover object-center"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={
            colorHex
              ? {
                  background: `linear-gradient(150deg, ${colorHex} 0%, ${colorHex}99 50%, ${colorHex}55 100%)`,
                }
              : undefined
          }
          aria-hidden
        >
          {!colorHex && <span className="bg-hover absolute inset-0" />}
          <span className="font-heading absolute -right-2 -bottom-8 text-[150px] leading-none font-extrabold text-white/10 select-none">
            {name.slice(0, 2)}
          </span>
        </div>
      )}
      {/* Le nom se lit sur n'importe quelle bannière : celle d'aespa est en paillettes roses. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, transparent 20%, color-mix(in srgb, var(--page) 72%, transparent) 62%, color-mix(in srgb, var(--page) 92%, transparent))',
        }}
        aria-hidden
      />
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3">
        <div className="min-w-0">
          {tags && <div className="flex flex-wrap items-center gap-1.5">{tags}</div>}
          <h1
            className="font-heading mt-1.5 truncate text-[32px] leading-tight font-extrabold tracking-[-0.02em]"
            style={{ textShadow: '0 2px 16px color-mix(in srgb, var(--page) 60%, transparent)' }}
          >
            {name}
          </h1>
          {meta && (
            <p className="text-foreground/85 line-clamp-2 text-xs font-medium text-balance">
              {meta}
            </p>
          )}
        </div>
        {follow && <div className="shrink-0 pb-1">{follow}</div>}
      </div>
    </div>
  )
}
