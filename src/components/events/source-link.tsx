import { SiFandom, SiYoutube } from '@icons-pack/react-simple-icons'
import { ExternalLink } from 'lucide-react'
import { eventSource } from '@/lib/events/source'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

const LOGOS: Record<string, typeof SiFandom> = { 'Kpop Wiki': SiFandom, YouTube: SiYoutube }

/**
 * D'où vient la date : son logo, à côté d'elle, pour qu'on puisse vérifier. Le nom reste dans
 * l'infobulle et pour les lecteurs d'écran. KOPIS n'a pas de logo connu : une flèche.
 */
export function SourceLink({ url, className }: { url: string | null; className?: string }) {
  const t = useT()
  const source = eventSource(url)
  if (!source) return null
  const Logo = LOGOS[source.label]
  return (
    <a
      href={source.href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      title={source.label}
      className={cn('text-faint inline-flex items-center justify-center', className)}
    >
      <span className="sr-only">
        {t('Source:')} {source.label}
      </span>
      {Logo ? (
        <Logo size={16} color="default" title={source.label} aria-hidden />
      ) : (
        <ExternalLink className="size-3.5" aria-hidden />
      )}
    </a>
  )
}
