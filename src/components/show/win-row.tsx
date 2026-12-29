import type { Route } from 'next'
import { Trophy } from 'lucide-react'
import Link from '@/components/ui/link'
import { ordinal } from '@/lib/i18n/ordinal'
import { SHOW_ID_BY_TITLE } from '@/lib/scrapers/music-shows/types'
import { useT } from '#i18n'

/** « 3e victoire sur Music Core · Angel Bite ». Le rang est celui de Wikipedia. */
export function WinRow({
  win,
  date,
}: {
  win: {
    show_title: string
    kst_day: string
    winner_song: string | null
    winner_nth: number | null
  }
  date: string
}) {
  const t = useT()
  const showId = SHOW_ID_BY_TITLE[win.show_title]
  return (
    <Link
      href={(showId ? `/show/${showId}/${win.kst_day}` : '/shows') as Route}
      className="border-amber/25 bg-amber/[0.06] hover:border-amber/50 flex items-center gap-2.5 rounded-lg border px-3 py-2 transition-colors"
    >
      <Trophy className="text-amber size-4 shrink-0" strokeWidth={2} aria-hidden />
      <span className="min-w-0 flex-1 truncate text-xs">
        <span className="font-semibold">
          {win.winner_nth
            ? t('{nth} win on {show}', {
                nth: ordinal(win.winner_nth, t.locale),
                show: win.show_title,
              })
            : t('Winner on {show}', { show: win.show_title })}
        </span>
        {win.winner_song && <span className="text-muted-foreground"> · {win.winner_song}</span>}
      </span>
      <span className="tabular text-muted-foreground shrink-0 text-[11px]">{date}</span>
    </Link>
  )
}
