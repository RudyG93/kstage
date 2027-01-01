'use client'

import { useId, useState, type ReactNode } from 'react'
import { ChevronDown, Play } from 'lucide-react'
import { ComebackLink, ListenLink, SearchLink } from '@/components/events/listen-link'
import { Expandable } from '@/components/ui/expandable'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { KIND_LABELS } from '@/lib/discs/kinds'
import type { ShownDisc } from '@/lib/discs/merge'
import { parseSpotifyArtistId } from '@/lib/spotify'
import { cn, shownFirst } from '@/lib/utils'
import { useT } from '#i18n'

const FEW = 5

interface Player {
  src: string
  height: string
}
const spotifyPlayer = (kind: 'album' | 'artist', id: string): Player => ({
  src: `https://open.spotify.com/embed/${kind}/${id}`,
  height: 'h-[352px]',
})

/** La ligne des titres populaires, parmi celles des disques. */
const TOP = 'top'

/** Ses disques. Celui qu'on ouvre se joue sur place, chez Spotify, sinon chez Apple Music. */
export function Discography({
  discs,
  artist,
}: {
  discs: readonly ShownDisc[]
  artist: { name: string; links: unknown }
}) {
  const t = useT()
  // Un seul lecteur à la fois : en ouvrir un autre arrête le premier.
  const [playing, setPlaying] = useState<string | null>(null)
  const artistId = parseSpotifyArtistId((artist.links as { spotify?: string } | null)?.spotify)
  if (discs.length === 0) return null

  const toggle = (key: string) => () => setPlaying(playing === key ? null : key)
  const shown = shownFirst(discs.length, FEW)
  const rows = (some: readonly ShownDisc[]) => (
    <ul className="divide-y">
      {some.map((disc) => (
        <DiscRow
          key={disc.key}
          disc={disc}
          artist={artist.name}
          isPlaying={playing === disc.key}
          onToggle={toggle(disc.key)}
        />
      ))}
    </ul>
  )
  return (
    <Panel>
      <PanelHeader label={t('Discography')} />
      {/* Sa photo et ses titres du moment, tels que Spotify les montre ce jour-là : rien n'est
          copié chez nous. */}
      {artistId && (
        <div className="border-b">
          <PlayerRow
            title={t('Top songs')}
            detail={t('Straight from Spotify')}
            player={spotifyPlayer('artist', artistId)}
            isPlaying={playing === TOP}
            onToggle={toggle(TOP)}
          />
        </div>
      )}
      {rows(discs.slice(0, shown))}
      {discs.length > shown && (
        <Expandable name="releases" more={t('All releases ({n})', { n: discs.length })}>
          {rows(discs.slice(shown))}
        </Expandable>
      )}
      <p className="text-muted-foreground border-t px-3 py-2 text-[11px]">
        {t.rich(
          'Listed by Apple Music, {musicbrainz} and {wiki}. Without an account, the players give previews.',
          {
            musicbrainz: (
              <a href="https://musicbrainz.org" className="underline underline-offset-2">
                MusicBrainz
              </a>
            ),
            wiki: (
              <a href="https://kpop.fandom.com" className="underline underline-offset-2">
                Kpop Wiki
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
  artist,
  isPlaying,
  onToggle,
}: {
  disc: ShownDisc
  artist: string
  isPlaying: boolean
  onToggle: () => void
}) {
  const t = useT()
  const { title, kind, released_on, spotifyId, apple, comeback } = disc
  const player = spotifyId
    ? spotifyPlayer('album', spotifyId)
    : apple && { src: apple.embedUrl, height: 'h-[450px]' }
  return (
    <li>
      <PlayerRow
        title={title}
        detail={`${t(KIND_LABELS[kind])} · ${released_on.slice(0, 4)}`}
        player={player}
        isPlaying={isPlaying}
        onToggle={onToggle}
      >
        {comeback && <ComebackLink slug={comeback} title={title} />}
        {/* Un logo promet le disque : jamais une recherche, jamais la page de l'artiste. */}
        {apple && <ListenLink href={apple.url} service="Apple Music" title={title} />}
        {spotifyId ? (
          <ListenLink
            href={`https://open.spotify.com/album/${spotifyId}`}
            service="Spotify"
            title={title}
          />
        ) : (
          <SearchLink artist={artist} title={title} />
        )}
      </PlayerRow>
    </li>
  )
}

/** Une ligne qui s'ouvre sur un lecteur ; à droite, ses liens. */
function PlayerRow({
  title,
  detail,
  player,
  isPlaying,
  onToggle,
  children,
}: {
  title: string
  detail: string
  player: Player | null
  isPlaying: boolean
  onToggle: () => void
  children?: ReactNode
}) {
  const playerId = useId()
  const text = (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-semibold">{title}</span>
      <span className="text-muted-foreground block truncate text-xs">{detail}</span>
    </span>
  )
  return (
    <>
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
        {children}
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
    </>
  )
}
