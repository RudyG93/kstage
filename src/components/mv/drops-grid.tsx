'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { MIN_RATINGS_SHOWN } from '@/lib/events/labels'
import { MvCard } from '@/components/group/mv-card'
import { useKeptState } from '@/hooks/use-kept-state'
import { cn } from '@/lib/utils'
import type { MvEvent } from '@/lib/events/queries'
import type { EventRating } from '@/lib/events/community'
import { loadMoreDrops } from '@/lib/events/drops-actions'
import { isRefused, reachable } from '@/lib/reachable'
import { useT } from '#i18n'

// Grille Latest drops CONTRÔLÉE : les pills All|Following et new|top
// étaient des <Link> ?feed=&sort= → chaque clic re-rendait la page côté
// serveur (« ça ralentit », retour Rudy). Les deux jeux de données arrivent
// du serveur, le filtre/tri se fait en mémoire.
export function DropsGrid({
  all,
  following,
  ratings,
  hasFollows,
  initialFeed,
  initialSort,
  initialCursor,
  timeZone,
}: {
  all: MvEvent[]
  following: MvEvent[]
  ratings: Record<string, EventRating>
  hasFollows: boolean
  initialFeed: 'all' | 'following'
  initialSort: 'new' | 'top'
  /** Curseur de la page suivante, null quand le catalogue est épuisé. */
  initialCursor: string | null
  timeZone: string
}) {
  const t = useT()
  const [feed, setFeed] = useKeptState('feed', initialFeed)
  const [sort, setSort] = useKeptState('sort', initialSort)
  // Les pages suivantes, chargées à la demande.
  const [extra, setExtra] = useKeptState('more', {
    rows: [] as MvEvent[],
    ratings: {} as Record<string, EventRating>,
    cursor: initialCursor,
  })
  const [loading, setLoading] = useState(false)

  const allRatings = { ...ratings, ...extra.ratings }

  // Le tri « top » ne voit QUE les pages chargées — il n'y a pas de classement
  // global côté client. Il ne doit donc au moins pas mentir sur la note : même
  // seuil que la page d'un MV, sinon la pill classait des clips dont la page
  // ne montre aucun score.
  const noted = (id: string) => {
    const r = allRatings[id]
    return r && r.count >= MIN_RATINGS_SHOWN ? r.avg : -1
  }
  const source = feed === 'following' ? following : [...all, ...extra.rows]
  const grid = sort === 'new' ? source : source.toSorted((a, b) => noted(b.id) - noted(a.id))

  // Aucun clip chargé n'atteint le seuil : la pill « top » n'aurait rien à
  // classer. On ne propose pas une commande sans effet.
  const canSortByTop = [...all, ...extra.rows, ...following].some((m) => noted(m.id) >= 0)

  async function onLoadMore() {
    if (!extra.cursor || loading) return
    setLoading(true)
    const page = await reachable(loadMoreDrops)(extra.cursor)
    // On garde le curseur : un second clic redemande la même page.
    if (isRefused(page)) toast.error(t(page.error))
    else {
      setExtra({
        rows: [...extra.rows, ...page.rows],
        ratings: { ...extra.ratings, ...page.ratings },
        cursor: page.nextCursor,
      })
    }
    setLoading(false)
  }

  const pill = (active: boolean) =>
    cn(
      'label-data-inline tap-target cursor-pointer rounded-sm px-2 py-1 text-xs transition-colors',
      active
        ? 'bg-foreground text-background'
        : 'bg-secondary text-muted-foreground hover:text-foreground',
    )

  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <h2 className="label-data">{t('Latest drops')}</h2>
          {hasFollows && (
            <div
              className="ml-2 flex items-center gap-1"
              role="radiogroup"
              aria-label={t('Feed filter')}
            >
              {(['all', 'following'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  role="radio"
                  aria-checked={feed === f}
                  onClick={() => setFeed(f)}
                  className={pill(feed === f)}
                >
                  {f === 'all' ? t('All') : t('Following')}
                </button>
              ))}
            </div>
          )}
        </div>
        <div
          className="flex items-center gap-1"
          role="radiogroup"
          aria-label={t('Sort drops')}
          hidden={!canSortByTop}
        >
          <span className="label-data-inline text-faint text-[11px]">{t('Sort:')}</span>
          {(['new', 'top'] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={sort === s}
              onClick={() => setSort(s)}
              className={pill(sort === s)}
            >
              {s === 'new' ? t('Newest') : t('Top')}
            </button>
          ))}
        </div>
      </div>
      {grid.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {feed === 'following'
            ? t('No music videos from your groups yet.')
            : t('No music videos tracked yet.')}
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-[9px] sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {grid.map((mv) => (
            <li key={mv.id}>
              <MvCard mv={mv} rating={allRatings[mv.id]} timeZone={timeZone} />
            </li>
          ))}
        </ul>
      )}
      {/* Uniquement sur « All » : le flux Following arrive complet du serveur,
          un bouton y promettrait une suite qui n'existe pas. */}
      {feed === 'all' && extra.cursor && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => void onLoadMore()}
            disabled={loading}
            className="border-border hover:bg-hover focus-visible:ring-ring/50 w-full cursor-pointer rounded-lg border py-2.5 text-xs font-semibold transition-colors outline-none focus-visible:ring-2 disabled:opacity-60"
          >
            {loading ? t('Loading…') : t('Load more')}
          </button>
        </div>
      )}
    </section>
  )
}
