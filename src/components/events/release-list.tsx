import { Fragment } from 'react'
import type { Route } from 'next'
import { Play } from 'lucide-react'
import { GroupThumb } from '@/components/events/group-thumb'
import { ListenLink } from '@/components/events/listen-link'
import { SourceLink } from '@/components/events/source-link'
import Link from '@/components/ui/link'
import { Panel } from '@/components/ui/panel'
import { KIND_LABELS } from '@/lib/discs/kinds'
import type { ComebackEntry } from '@/lib/events/comeback-months'
import { groupHref } from '@/lib/events/href'
import { INTL_LOCALES } from '@/lib/i18n/config'
import { dateFormat } from '@/lib/i18n/formats'
import { cn } from '@/lib/utils'
import { useT } from '#i18n'

const button =
  'bg-secondary hover:bg-hover inline-flex min-h-9 shrink-0 items-center justify-center rounded-md transition-colors'

/** Les sorties, jour par jour. */
export function ReleaseList({
  entries,
  isPast = false,
  dayAs: Day = 'h2',
}: {
  entries: readonly ComebackEntry[]
  /** Un jour passé : tout y est sorti, inutile de l'écrire à chaque ligne. */
  isPast?: boolean
  /** `h3` sous « À venir » et « Déjà sorti ». */
  dayAs?: 'h2' | 'h3'
}) {
  const { locale } = useT()
  const byDay = Map.groupBy(entries, (e) => e.day)
  return [...byDay].map(([day, rows]) => (
    <section key={day} className="space-y-1.5">
      <Day className="text-muted-foreground text-sm font-semibold">
        {dateFormat(INTL_LOCALES[locale], {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          timeZone: 'UTC',
        }).format(new Date(`${day}T00:00:00Z`))}
      </Day>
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
  const { group, singers, kind, title, href, time, isOut, mvSlug, listen, sourceUrl } = entry
  return (
    <li className="flex items-center gap-3 px-3 py-1.5">
      <GroupThumb name={group.name} imageUrl={group.image_url} href={groupHref(group)} />
      <span className="min-w-0 flex-1">
        {href ? (
          <Link
            href={href}
            className="block truncate py-0.5 text-sm font-semibold underline-offset-4 hover:underline"
          >
            {title}
          </Link>
        ) : (
          <span className="block truncate py-0.5 text-sm font-semibold">{title}</span>
        )}
        {/* Deux liens l'un sur l'autre : 24 px chacun, pour que le doigt tombe sur le bon. */}
        <span className="text-muted-foreground block truncate text-xs leading-6">
          {singers.map((singer, i) => (
            <Fragment key={singer.group.slug}>
              {i > 0 && ', '}
              <Link
                href={groupHref(singer.group) as Route}
                className="hover:text-foreground inline-block transition-colors"
              >
                {singer.name}
              </Link>
            </Fragment>
          ))}
          {kind && ` · ${t(KIND_LABELS[kind])}`}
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
            <ListenLink href={listen.appleMusic} service="Apple Music" title={title} />
            <ListenLink href={listen.spotify} service="Spotify" title={title} />
          </>
        )}
      </span>
      {!listen && (
        <span className="flex shrink-0 items-center gap-2.5 empty:hidden">
          {!isOut && time && (
            <span className="tabular text-muted-foreground text-xs">{`${time} KST`}</span>
          )}
          <SourceLink url={sourceUrl} className={cn(button, 'min-w-9')} />
        </span>
      )}
    </li>
  )
}
