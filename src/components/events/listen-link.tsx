import { SiApplemusic, SiSpotify } from '@icons-pack/react-simple-icons'
import { Search } from 'lucide-react'
import { spotifySearch } from '@/lib/spotify'
import { useT } from '#i18n'

const SERVICES = {
  'Apple Music': { Icon: SiApplemusic, color: '#FA2D48' },
  Spotify: { Icon: SiSpotify, color: '#1DB954' },
} as const

const BUTTON =
  'bg-secondary hover:bg-hover inline-flex size-9 shrink-0 items-center justify-center rounded-md transition-colors'

/** Ouvre un disque chez Apple Music ou Spotify : l'appli si elle est là, sinon le site. */
export function ListenLink({
  href,
  service,
  title,
}: {
  href: string
  service: keyof typeof SERVICES
  title: string
}) {
  const t = useT()
  const { Icon, color } = SERVICES[service]
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={service}
      aria-label={t('Listen to {title} on {service}', { title, service })}
      className={BUTTON}
    >
      <Icon size={16} color={color} aria-hidden />
    </a>
  )
}

/** Personne ne connaît sa page : une loupe, pas le logo, qui promettrait le disque. */
export function SearchLink({ artist, title }: { artist: string; title: string }) {
  const t = useT()
  const label = t('Search {title} on Spotify', { title })
  return (
    <a
      href={spotifySearch(artist, title)}
      target="_blank"
      rel="noopener noreferrer"
      title={label}
      aria-label={label}
      className={BUTTON}
    >
      <Search className="text-muted-foreground size-4" aria-hidden />
    </a>
  )
}
