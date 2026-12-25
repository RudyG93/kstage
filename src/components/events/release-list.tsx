import type { ReactNode } from 'react'
import type { Route } from 'next'
import { SiApplemusic, SiSpotify } from '@icons-pack/react-simple-icons'
import { Play } from 'lucide-react'
import { GroupThumb } from '@/components/events/group-thumb'
import { SourceLink } from '@/components/events/source-link'
import Link from '@/components/ui/link'
import { Panel } from '@/components/ui/panel'
import type { ComebackEntry } from '@/lib/events/comeback-months'
import { groupHref } from '@/lib/events/href'
import { INTL_LOCALES } from '@/lib/i18n/config'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

const button =
  'bg-secondary hover:bg-hover inline-flex min-h-9 shrink-0 items-center justify-center rounded-md transition-colors'

/** Les sorties, jour par jour. */
export function ReleaseList({
  entries,
  isPast = false,
}: {
  entries: readonly ComebackEntry[]
  /** Un jour passé : tout y est sorti, inutile de l'écrire à chaque ligne. */
  isPast?: boolean
}) {
  const { locale } = useT()
  const byDay = Map.groupBy(entries, (e) => e.day)
  return [...byDay].map(([day, rows]) => (
    <section key={day} className="space-y-1.5">
      <h3 className="text-muted-foreground text-sm font-semibold">
        {new Intl.DateTimeFormat(INTL_LOCALES[locale], {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          timeZone: 'UTC',
        }).format(new Date(`${day}T00:00:00Z`))}
      </h3>
      <Panel>
        <ul className="divide-y">
          {rows.map((entry) => (
            <ReleaseRow key={entry.id} entry={entry} isPast={isPast} />
          ))}
        </ul>
      </Panel>
    </section>
  ))
}

function ReleaseRow({ entry, isPast }: { entry: ComebackEntry; isPast: boolean }) {
  const t = useT()
  const { group, title, time, isOut, mvSlug, listen, sourceUrl } = entry
  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <GroupThumb name={group.name} imageUrl={group.image_url} href={groupHref(group)} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{title}</span>
        <span className="text-muted-foreground block truncate text-xs">
          <Link
            href={groupHref(group) as Route}
            className="hover:text-foreground transition-colors"
          >
            {group.name}
          </Link>
          {!isPast && isOut && ` · ${t('Out')}`}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        {mvSlug && (
          <Link
            href={`/mv/${mvSlug}` as Route}
            aria-label={t('Watch the {title} MV', { title })}
            className={cn(button, 'min-w-9 gap-1 px-2.5 text-xs font-medium')}
          >
            <Play className="size-3" aria-hidden />
            <span className={listen ? 'max-sm:sr-only' : undefined}>{t('MV')}</span>
          </Link>
        )}
        {listen && (
          <>
            <ListenLink href={listen.appleMusic} service="Apple Music" title={title}>
              <SiApplemusic size={16} color="#FA2D48" aria-hidden />
            </ListenLink>
            <ListenLink href={listen.spotify} service="Spotify" title={title}>
              <SiSpotify size={16} color="#1DB954" aria-hidden />
            </ListenLink>
          </>
        )}
      </span>
      {!listen && (
        <span className="flex shrink-0 flex-col items-end gap-0.5 text-right empty:hidden">
          {!isOut && time && (
            <span className="tabular text-muted-foreground text-xs">{`${time} KST`}</span>
          )}
          <SourceLink url={sourceUrl} />
        </span>
      )}
    </li>
  )
}

function ListenLink({
  href,
  service,
  title,
  children,
}: {
  href: string
  service: string
  title: string
  children: ReactNode
}) {
  const t = useT()
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={service}
      aria-label={t('Listen to {title} on {service}', { title, service })}
      className={cn(button, 'size-9')}
    >
      {children}
    </a>
  )
}
