import { ExternalLink } from 'lucide-react'
import { eventSource } from '@/lib/events/source'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

/**
 * D'où vient la date : affiché à côté d'elle, pour qu'on puisse vérifier.
 * `compact` : l'icône seule, là où toute la liste a la même source, nommée en
 * bas de page.
 */
export function SourceLink({ url, compact = false }: { url: string | null; compact?: boolean }) {
  const t = useT()
  const source = eventSource(url)
  if (!source) return null
  if (!source.href) return <span className="text-faint text-[11px]">{source.label}</span>
  return (
    <a
      href={source.href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className={cn(
        'text-faint hover:text-foreground inline-flex items-center gap-1 text-[11px] transition-colors',
        compact ? 'size-11 justify-center' : 'tap-target',
      )}
    >
      <span className="sr-only">{t('Source:')} </span>
      <span className={compact ? 'sr-only' : undefined}>{source.label}</span>
      <ExternalLink className={compact ? 'size-3.5' : 'size-3'} aria-hidden />
    </a>
  )
}
