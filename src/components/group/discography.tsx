'use client'

import { useId, useState } from 'react'
import { ChevronDown, Play } from 'lucide-react'
import { ListenLink } from '@/components/events/listen-link'
import { Expandable } from '@/components/ui/expandable'
import { Panel, PanelHeader } from '@/components/ui/panel'
import type { ShownDisc } from '@/lib/discs/merge'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

const SHOWN = 5
const KINDS = { album: 'Album', ep: 'EP', single: 'Single' } as const

/** Ses disques. Celui qu'on ouvre se joue sur place, chez Spotify, sinon chez Apple Music. */
export function Discography({ discs }: { discs: readonly ShownDisc[] }) {
  const t = useT()
  // Un seul lecteur à la fois : en ouvrir un autre arrête le premier.
  const [playing, setPlaying] = useState<string | null>(null)
  if (discs.length === 0) return null

  const rows = (some: readonly ShownDisc[]) => (
    <ul className="divide-y">
      {some.map((disc) => (
        <DiscRow
          key={disc.key}
          disc={disc}
          isPlaying={playing === disc.key}
          onToggle={() => setPlaying(playing === disc.key ? null : disc.key)}
        />
      ))}
    </ul>
  )
  return (
    <Panel>
      <PanelHeader label={t('Discography')} />
      {rows(discs.slice(0, SHOWN))}
      {discs.length > SHOWN && (
        <Expandable more={t('All releases ({n})', { n: discs.length })}>
          {rows(discs.slice(SHOWN))}
        </Expandable>
      )}
      <p className="text-muted-foreground border-t px-3 py-2 text-[11px]">
        {t.rich(
          'Listed by Apple Music and {musicbrainz}. Without an account, the players give previews.',
          {
            musicbrainz: (
              <a href="https://musicbrainz.org" className="underline underline-offset-2">
                MusicBrainz
              </a>
            ),
          },
        )}
      </p>
    </Panel>
  )
}

function DiscRow({
  disc,
  isPlaying,
  onToggle,
}: {
  disc: ShownDisc
  isPlaying: boolean
  onToggle: () => void
}) {
  const t = useT()
  const playerId = useId()
  const { title, kind, released_on, spotifyId, apple } = disc
  const player = spotifyId
    ? { src: `https://open.spotify.com/embed/album/${spotifyId}`, height: 'h-[352px]' }
    : apple && { src: apple.embedUrl, height: 'h-[450px]' }
  const text = (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-semibold">{title}</span>
      <span className="text-muted-foreground block truncate text-xs">
        {t(KINDS[kind])} · {released_on.slice(0, 4)}
      </span>
    </span>
  )
  return (
    <li>
      <div className="flex items-center gap-1.5 pr-3">
        {player ? (
          <button
            type="button"
            aria-expanded={isPlaying}
            aria-controls={playerId}
            onClick={onToggle}
            className="hover:bg-hover focus-visible:ring-primary/40 flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset"
          >
            <span
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-full transition-colors',
                isPlaying ? 'bg-primary text-primary-foreground' : 'bg-secondary',
              )}
              aria-hidden
            >
              {isPlaying ? (
                <ChevronDown className="size-4" />
              ) : (
                <Play className="ml-0.5 size-3.5 fill-current" />
              )}
            </span>
            {text}
          </button>
        ) : (
          <div className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pr-3 pl-[60px]">
            {text}
          </div>
        )}
        {/* Un logo promet le disque : jamais une recherche, jamais la page de l'artiste. */}
        {apple && <ListenLink href={apple.url} service="Apple Music" title={title} />}
        {spotifyId && (
          <ListenLink
            href={`https://open.spotify.com/album/${spotifyId}`}
            service="Spotify"
            title={title}
          />
        )}
      </div>
      {/* Rien n'est demandé à Spotify ni à Apple avant ce clic. Lecteurs tels quels : leurs
          conditions interdisent de les modifier ou de les recouvrir. */}
      <div id={playerId} hidden={!isPlaying} className="px-3 pb-3">
        {isPlaying && player && (
          <iframe
            src={player.src}
            title={title}
            allow="autoplay *; clipboard-write; encrypted-media *; fullscreen *; picture-in-picture"
            className={cn('w-full rounded-xl [color-scheme:normal]', player.height)}
          />
        )}
      </div>
    </li>
  )
}
