import type { Metadata } from 'next'
import { Suspense } from 'react'
import { ClipPoster } from '@/components/events/clip-poster'
import { LeftRail } from '@/components/layout/page-rails'
import { Rail, RailStack } from '@/components/rails/rail-stack'
import { ComingUpBlock } from '@/components/rails/event-blocks'
import { OnThisDayBlock } from '@/components/rails/recap-blocks'
import { PromotingNowBlock } from '@/components/rails/discovery-blocks'
import { RailSkeleton } from '@/components/ui/rail-skeleton'
import { MvChart } from '@/components/mv/mv-chart'
import { DropsGrid } from '@/components/mv/drops-grid'
import { getAllMvs, getMvsPage } from '@/lib/events/queries'
import { getRatingsForEvents } from '@/lib/events/community'
import { getTopRatedByPeriods } from '@/lib/events/top-rated'
import { getFollowedReach } from '@/lib/follows/soloists'
import { getViewerTimeZone } from '@/lib/profiles/timezone'
import { getT } from '@/lib/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return {
    title: t('Drops'),
    description: t('Browse all k-pop music videos tracked on KStage.'),
    alternates: { canonical: '/mvs' },
  }
}

// Le dernier clip en affiche, les mieux notés dessous, puis la grille avec
// filtre All|Following. Les rails par groupe suivi sont retirés —
// ils dupliquaient les pages groupe, poussaient le contenu sous le fold pour
// les gros followers, et servaient le carré du groupe brut en bande 64px
// (visages coupés, source divergente des pages groupe — reproche de Rudy).

export default async function MvsPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; feed?: string }>
}) {
  const t = await getT()
  const sp = await searchParams
  const sort = sp.sort === 'top' ? 'top' : 'new'
  const followed = await getFollowedReach()
  const feed = sp.feed === 'following' && followed.size > 0 ? 'following' : 'all'

  // Les DEUX jeux (All + Following) partent au client : les pills filtrent en
  // mémoire au lieu d'une navigation ?feed=&sort= qui re-rendait la page.
  const [latest, followingMvs, topRated, timeZone] = await Promise.all([
    // 31 = le hero + 30 de grille ; le curseur prend le relais au clic.
    getMvsPage({ limit: 31 }),
    followed.size > 0 ? getAllMvs({ groupIds: [...followed], limit: 30 }) : Promise.resolve([]),
    getTopRatedByPeriods(5),
    getViewerTimeZone(),
  ])

  const hero = latest.rows[0] ?? null
  const allGrid = latest.rows.filter((m) => m.id !== hero?.id)
  const ratings = await getRatingsForEvents([...allGrid, ...followingMvs].map(({ id }) => id))

  return (
    <div className="mx-auto w-full max-w-[1400px] px-3 py-4 md:px-4 md:py-6">
      <div className="flex flex-col gap-6 lg:flex-row">
        <LeftRail className="order-2 shrink-0 lg:order-1 lg:w-60" invite />

        <div className="order-1 min-w-0 flex-1 space-y-4 lg:order-2">
          <h1 className="font-heading text-[17px] font-extrabold tracking-[-0.01em]">
            {t('Drops')}
          </h1>

          {hero && (
            <ClipPoster
              mv={hero}
              label={`${t('Latest drop')} · ${hero.groups.name}`}
              timeZone={timeZone}
              size="feature"
              priority
            />
          )}

          <MvChart periods={topRated} timeZone={timeZone} />

          <DropsGrid
            all={allGrid}
            following={followingMvs}
            ratings={Object.fromEntries(ratings)}
            hasFollows={followed.size > 0}
            initialFeed={feed}
            initialSort={sort}
            initialCursor={latest.nextCursor}
            timeZone={timeZone}
          />
        </div>

        {/* Rail contextuel : « Coming up » = le miroir FUTUR du
            contenu central (les drops passés) — l'ancien « Recent comebacks »
            dupliquait la page et son lien pointait ici même (retour Rudy). */}
        <Rail className="order-3 lg:w-80">
          <Suspense fallback={<RailSkeleton />}>
            <RailStack>
              <ComingUpBlock />
              {/* Le centre de /mvs sert le récent (3 173 clips, les 31 derniers
                  affichés) : l'archive n'avait aucune surface. Miroir passé du
                  « Coming up » juste au-dessus. */}
              <OnThisDayBlock />
              {/* Discussions rendait du VIDE ici (6 commentaires en base, seuil a 3).
                  Le palmarès des passages music-show, lui, est peuplé — et le
                  centre de /mvs ne montre que des clips. */}
              <PromotingNowBlock />
            </RailStack>
          </Suspense>
        </Rail>
      </div>
    </div>
  )
}
