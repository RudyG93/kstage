import { Suspense } from 'react'
import { MIN_RATINGS_SHOWN } from '@/lib/events/labels'
import { agencyLabel } from '@/lib/groups/agency'
import type { Metadata } from 'next'
import type { Route } from 'next'
import Link from '@/components/ui/link'
import Image from 'next/image'
import { Star } from 'lucide-react'
import { ReleaseRows } from '@/components/search/release-rows'
import { SearchInput } from '@/components/search/search-input'
import { QueueRow } from '@/components/events/queue-row'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { FollowButton } from '@/components/follow-button'
import { EmptyState } from '@/components/ui/empty-state'
import { RailSkeleton } from '@/components/ui/rail-skeleton'
import { NewGroupsBlock, PromotingNowBlock } from '@/components/rails/discovery-blocks'
import { ComingUpBlock } from '@/components/rails/event-blocks'
import { searchAll, type SearchLimits } from '@/lib/search/queries'
import { getRatingsForEvents } from '@/lib/events/community'
import { foldEvents } from '@/lib/events/grouping'
import { groupHref } from '@/lib/events/href'
import { getFollowedGroupIds } from '@/lib/follows/queries'
import { extractYouTubeId } from '@/lib/events/youtube-id'
import { artistOf } from '@/lib/events/listen'
import { displaySongTitle } from '@/lib/events/title'
import { faceCrop } from '@/lib/images/cloudinary'
import { getViewer } from '@/lib/supabase/viewer'
import { getViewerTimeZone } from '@/lib/profiles/timezone'
import { trackEvent } from '@/lib/analytics/track'
import { cn } from '@/lib/utils'
import { getT } from '@/lib/i18n/server'
import type { PlainMessage } from '@/lib/i18n/translate'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return {
    title: t('Search'),
    description: t('Search k-pop groups, artists, MVs and events on KStage.'),
    // Une seule URL canonique pour les 4 variantes `?seg=` et n'importe quel
    // `?q=` reçu en backlink — sinon chaque requête indexée est une page mince
    // de plus en concurrence avec les vraies.
    alternates: { canonical: '/search' },
  }
}

type Segment = 'all' | 'groups' | 'artists' | 'releases' | 'mvs' | 'events'
const SEGMENTS: Segment[] = ['all', 'groups', 'artists', 'releases', 'mvs', 'events']
const SEGMENT_LABELS: Record<Segment, PlainMessage> = {
  all: 'All',
  groups: 'Groups',
  artists: 'Artists',
  releases: 'Comebacks',
  mvs: 'MVs',
  events: 'Events',
}

/** « Tout » donne un aperçu de chaque sorte ; son onglet, la liste. */
const LIMITS: Record<Segment, SearchLimits> = {
  all: { groups: 5, members: 9, releases: 5, mvs: 6, events: 6 },
  groups: { groups: 40, members: 0, releases: 0, mvs: 0, events: 0 },
  artists: { groups: 0, members: 40, releases: 0, mvs: 0, events: 0 },
  releases: { groups: 0, members: 0, releases: 60, mvs: 0, events: 0 },
  mvs: { groups: 0, members: 0, releases: 0, mvs: 60, events: 0 },
  events: { groups: 0, members: 0, releases: 0, mvs: 0, events: 60 },
}

// Recherche globale : groupes + MVs + events — le gap « findabilité »
// de l'audit UX. Server component sur ?q=&seg=, saisie debouncée côté client.
export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; seg?: string }>
}) {
  const t = await getT()
  const sp = await searchParams
  const q = (sp.q ?? '').trim()
  const seg: Segment = SEGMENTS.includes(sp.seg as Segment) ? (sp.seg as Segment) : 'all'

  const { user } = await getViewer()
  const timeZone = await getViewerTimeZone()

  const [{ groups, members, releases, mvs, events }, followedIds] = await Promise.all([
    searchAll(q, LIMITS[seg]),
    getFollowedGroupIds(),
  ])
  const ratings = await getRatingsForEvents(mvs.map((mv) => mv.id))

  // Un soliste déjà listé côté Groupes ne repasse pas côté Artists : c'est la
  // même page, et sa carte groupe pointe désormais droit dessus.
  const soloSlugs = new Set(groups.map((g) => g.artist_slug).filter(Boolean))
  const artists = members.filter((m) => !m.slug || !soloSlugs.has(m.slug))
  const hasResults = [groups, artists, releases, mvs, events].some((found) => found.length > 0)

  // Signal produit « trou de catalogue » : chaque recherche vide
  // compte (pas de dédup) — c'est la liste brute qui intéresse l'admin.
  if (q && !hasResults) {
    await trackEvent('search_no_results', {
      userId: user?.id ?? null,
      props: { q: q.slice(0, 80), seg },
    })
  }
  const segHref = (target: Segment) => {
    const params = new URLSearchParams()
    if (q) params.set('q', q)
    if (target !== 'all') params.set('seg', target)
    const qs = params.toString()
    return qs ? `/search?${qs}` : '/search'
  }

  // « Tout » en montre quelques-uns : l'onglet a la suite.
  const seeAll = (target: Exclude<Segment, 'all'>, shown: number, limit: number) =>
    seg === 'all' && shown >= limit
      ? { label: t('All'), href: segHref(target) as Route }
      : undefined

  const topResult = groups[0]

  return (
    <div className="mx-auto w-full max-w-3xl px-3 py-4 md:px-4 md:py-6">
      <div className="space-y-3">
        {/* La page n'avait aucun titre de niveau 1 : un lecteur d'écran y
            arrivait sans savoir où il était, et c'est la destination du bouton
            central de la barre mobile. `sr-only` parce que le champ de saisie
            EST le titre visuel de cette page. */}
        <h1 className="sr-only">{t('Search')}</h1>
        <SearchInput />

        {/* Réponses à la saisie PRÉCÉDENTE dès qu'on retape : cf. SearchInput. */}
        <div className="space-y-3 transition-opacity peer-data-[search=instant]/search:hidden peer-data-[search=waiting]/search:opacity-50">
          {/* Segments masqués tant que la requête est vide : ils ne filtrent
            rien et occupent le premier écran de la page la plus ouverte de
            l'app (le bouton central de la barre mobile pointe ici). */}
          {q && (
            <nav aria-label={t('Search scope')} className="flex flex-wrap gap-1">
              {SEGMENTS.map((s) => (
                <Link
                  key={s}
                  href={segHref(s) as Route}
                  aria-current={seg === s ? 'true' : undefined}
                  className={cn(
                    'label-data-inline inline-flex min-h-9 items-center rounded-md px-2.5 text-xs transition-colors',
                    seg === s
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t(SEGMENT_LABELS[s])}
                </Link>
              ))}
            </nav>
          )}

          {!q ? (
            <>
              <p className="text-faint pt-2 text-center text-xs">
                {t(
                  'Search covers groups, artists, comebacks, MVs and events — one box for everything.',
                )}
              </p>
              {/* Une recherche vide rendait UNE phrase grise sur tout l'écran.
                Ces trois blocs existent déjà, sont cachés et vivants en prod —
                on ne fait que les poser là où il n'y avait rien. En grille :
                ils sont dessinés pour un rail de 320 px, empilés dans une
                colonne de 768 px ils liraient comme une sidebar orpheline. */}
              <div className="grid grid-cols-1 gap-3 pt-2 md:grid-cols-2">
                <Suspense fallback={<RailSkeleton />}>
                  <PromotingNowBlock />
                </Suspense>
                <Suspense fallback={<RailSkeleton />}>
                  <NewGroupsBlock />
                </Suspense>
                <Suspense fallback={<RailSkeleton />}>
                  <ComingUpBlock />
                </Suspense>
              </div>
            </>
          ) : !hasResults ? (
            <EmptyState
              title={t('No results for “{query}”', { query: q })}
              description={t('Try another spelling, or browse the full directory.')}
              action={{ label: t('Browse groups'), href: '/groups' }}
            />
          ) : (
            <div className="space-y-3">
              {topResult && (
                <Panel>
                  <PanelHeader label={t('Top result')} />
                  <div className="relative">
                    <Link
                      href={groupHref(topResult) as Route}
                      className="hover:bg-secondary/60 flex items-center gap-3 p-3 pr-24 transition-colors"
                    >
                      {topResult.image_url ? (
                        <Image
                          src={faceCrop(topResult.image_url, 92, 92)}
                          alt=""
                          width={46}
                          height={46}
                          unoptimized
                          className="size-[46px] shrink-0 rounded-lg object-cover"
                          aria-hidden
                        />
                      ) : (
                        <span
                          className="bg-hover text-muted-foreground flex size-[46px] shrink-0 items-center justify-center rounded-lg text-lg font-bold"
                          aria-hidden
                        >
                          {topResult.name[0]}
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">
                          {topResult.name}
                        </span>
                        <span className="text-muted-foreground block truncate text-[11px]">
                          {topResult.is_solo ? t('Solo') : t('Group')}
                          {topResult.agency ? ` · ${agencyLabel(topResult.agency, t)}` : ''}
                        </span>
                      </span>
                    </Link>
                    <div className="absolute top-1/2 right-3 -translate-y-1/2">
                      <FollowButton
                        groupId={topResult.id}
                        initialFollowing={followedIds.has(topResult.id)}
                        pill
                      />
                    </div>
                  </div>
                </Panel>
              )}

              {groups.length > 1 && (
                <Panel>
                  <PanelHeader
                    label={t('Groups')}
                    action={seeAll('groups', groups.length, LIMITS.all.groups)}
                  />
                  <div className="divide-y">
                    {groups.slice(1).map((g) => (
                      <Link
                        key={g.id}
                        href={groupHref(g) as Route}
                        className="hover:bg-secondary/60 flex min-h-[44px] items-center gap-2.5 px-3 py-1.5 transition-colors"
                      >
                        {g.image_url ? (
                          <Image
                            src={faceCrop(g.image_url, 64, 64)}
                            alt=""
                            width={32}
                            height={32}
                            unoptimized
                            className="size-8 shrink-0 rounded-[7px] object-cover"
                            aria-hidden
                          />
                        ) : (
                          <span
                            className="bg-hover text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-[7px] text-xs font-bold"
                            aria-hidden
                          >
                            {g.name[0]}
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold">{g.name}</span>
                          <span className="text-muted-foreground block truncate text-[11px]">
                            {g.is_solo ? t('Solo') : t('Group')}
                            {g.agency ? ` · ${agencyLabel(g.agency, t)}` : ''}
                          </span>
                        </span>
                      </Link>
                    ))}
                  </div>
                </Panel>
              )}

              {artists.length > 0 && (
                <Panel>
                  <PanelHeader
                    label={t('Artists')}
                    action={seeAll('artists', members.length, LIMITS.all.members)}
                  />
                  <div className="divide-y">
                    {artists.map((m) => (
                      <Link
                        key={m.id}
                        href={`/artists/${m.slug}`}
                        className="hover:bg-secondary/60 flex min-h-[44px] items-center gap-2.5 px-3 py-1.5 transition-colors"
                      >
                        {m.photo ? (
                          <Image
                            src={faceCrop(m.photo, 64, 64)}
                            alt=""
                            width={32}
                            height={32}
                            unoptimized
                            className="size-8 shrink-0 rounded-full object-cover"
                            aria-hidden
                          />
                        ) : (
                          <span
                            className="bg-hover text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                            aria-hidden
                          >
                            {m.name[0]}
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold">{m.name}</span>
                          <span className="text-muted-foreground block truncate text-[11px]">
                            {m.group}
                          </span>
                        </span>
                      </Link>
                    ))}
                  </div>
                </Panel>
              )}

              {releases.length > 0 && (
                <Panel>
                  <PanelHeader
                    label={t('Comebacks')}
                    action={seeAll('releases', releases.length, LIMITS.all.releases)}
                  />
                  <ReleaseRows releases={releases} timeZone={timeZone} />
                </Panel>
              )}

              {mvs.length > 0 && (
                <Panel>
                  <PanelHeader
                    label={t('MVs')}
                    action={seeAll('mvs', mvs.length, LIMITS.all.mvs)}
                  />
                  <div className="divide-y">
                    {mvs.map((mv) => {
                      const rating = ratings.get(mv.id)
                      const videoId = extractYouTubeId(mv.source_url)
                      const thumb = videoId
                        ? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`
                        : null
                      return (
                        <Link
                          key={mv.id}
                          href={`/mv/${mv.slug}`}
                          className="hover:bg-secondary/60 flex min-h-[44px] items-center gap-2.5 px-3 py-1.5 transition-colors"
                        >
                          {thumb ? (
                            <Image
                              src={thumb}
                              alt=""
                              width={56}
                              height={32}
                              unoptimized
                              className="h-8 w-14 shrink-0 rounded-sm object-cover"
                              aria-hidden
                            />
                          ) : (
                            <span className="bg-muted h-8 w-14 shrink-0 rounded-sm" aria-hidden />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-semibold">
                              {displaySongTitle(mv.title, mv.groups?.name)}
                            </span>
                            <span className="text-muted-foreground block truncate text-[11px]">
                              {artistOf(mv)}
                            </span>
                          </span>
                          {rating && rating.count >= MIN_RATINGS_SHOWN && (
                            <span className="flex shrink-0 items-center gap-1">
                              <Star className="fill-amber text-amber size-3" aria-hidden />
                              <span className="tabular text-xs font-semibold">
                                {rating.avg.toFixed(1)}
                              </span>
                            </span>
                          )}
                        </Link>
                      )
                    })}
                  </div>
                </Panel>
              )}

              {events.length > 0 && (
                <Panel>
                  <PanelHeader
                    label={t('Events')}
                    action={seeAll('events', events.length, LIMITS.all.events)}
                  />
                  <div className="divide-y">
                    {foldEvents(events).map((event) => (
                      <QueueRow key={event.id} event={event} timeZone={timeZone} />
                    ))}
                  </div>
                </Panel>
              )}
            </div>
          )}

          {q && hasResults && (
            <p className="text-faint pt-2 text-center text-[11px]">
              {t(
                'Search covers groups, artists, comebacks, MVs and events — one box for everything.',
              )}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
