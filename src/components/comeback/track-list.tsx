import type { Route } from 'next'
import { Play } from 'lucide-react'
import { Expandable } from '@/components/ui/expandable'
import Link from '@/components/ui/link'
import { Panel, PanelHeader } from '@/components/ui/panel'
import type { ShownTrack } from '@/lib/comebacks/story'
import { INTL_LOCALES } from '@/lib/i18n/config'
import { numberFormat } from '@/lib/i18n/formats'
import { shownFirst } from '@/lib/utils'
import { useT } from '#i18n'

const FEW = 12
const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** Les titres du disque. Le principal est marqué, et ceux qui ont un clip y mènent. */
export function TrackList({ tracks }: { tracks: readonly ShownTrack[] }) {
  const t = useT()
  // Un seul titre : c'est le nom de la page.
  if (tracks.length < 2) return null
  const shown = shownFirst(tracks.length, FEW)
  const total = tracks.reduce((sum, { seconds }) => sum + (seconds ?? 0), 0)
  const isTimed = tracks.every(({ seconds }) => seconds !== null)
  const rows = (some: readonly ShownTrack[], from: number) => (
    <ol className="divide-y" start={from + 1}>
      {some.map((track, i) => (
        <TrackRow key={from + i} track={track} number={from + i + 1} />
      ))}
    </ol>
  )
  return (
    <Panel>
      <PanelHeader
        label={t('Track list ({n})', { n: tracks.length })}
        right={
          isTimed && (
            <span className="tabular text-muted-foreground text-[11px]">
              {numberFormat(INTL_LOCALES[t.locale], {
                style: 'unit',
                unit: 'minute',
              }).format(Math.round(total / 60))}
            </span>
          )
        }
      />
      {rows(tracks.slice(0, shown), 0)}
      {tracks.length > shown && (
        <Expandable name="tracks" more={t('Show all {n}', { n: tracks.length })}>
          {rows(tracks.slice(shown), shown)}
        </Expandable>
      )}
    </Panel>
  )
}

function TrackRow({ track, number }: { track: ShownTrack; number: number }) {
  const t = useT()
  const { title, original, credit, seconds, isTitleTrack, mvSlug } = track
  return (
    <li className="flex min-h-11 items-center gap-3 px-3 py-2">
      <span className="tabular text-muted-foreground w-5 shrink-0 text-right text-xs" aria-hidden>
        {number}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">
          {title}
          {isTitleTrack && (
            <span className="bg-secondary ml-2 rounded px-1.5 py-0.5 align-middle text-[11px] font-medium whitespace-nowrap">
              {t('Title track')}
            </span>
          )}
        </span>
        {(original || credit) && (
          <span className="text-muted-foreground block text-xs">
            {[original, credit].filter(Boolean).join(' · ')}
          </span>
        )}
      </span>
      {mvSlug && (
        <Link
          href={`/mv/${mvSlug}` as Route}
          aria-label={t('Watch the {title} MV', { title })}
          className="bg-secondary hover:bg-hover inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors"
        >
          <Play className="size-3" aria-hidden />
          {t('MV')}
        </Link>
      )}
      {seconds !== null && (
        <span className="tabular text-muted-foreground w-9 shrink-0 text-right text-xs">
          {clock(seconds)}
        </span>
      )}
    </li>
  )
}
