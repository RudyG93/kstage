import { Suspense } from 'react'
import Link from '@/components/ui/link'
import { Disc3, Ticket } from 'lucide-react'
import { LeftRail } from '@/components/layout/page-rails'
import { Rail, RailStack } from '@/components/rails/rail-stack'
import { JustAnnouncedBlock } from '@/components/rails/event-blocks'
import { RookiesBlock } from '@/components/rails/discovery-blocks'
import { CalendarFeed } from '@/components/account/calendar-feed'
import { getViewer } from '@/lib/supabase/viewer'
import { createClient } from '@/lib/supabase/server'
import { SITE_URL } from '@/lib/site'
import { RailSkeleton } from '@/components/ui/rail-skeleton'
import { GroupFilter } from '@/components/home/group-filter'
import { FilterChips } from '@/components/calendar/filter-chips'
import { MobileGroupFilter } from '@/components/calendar/mobile-group-filter'
import { CalendarFilterProvider, CalendarEvents } from '@/components/calendar/calendar-filters'
import { getCalendarMonthEvents } from '@/lib/events/calendar-month'
import { slugsOf } from '@/lib/events/grouping'
import { getGroupsCached } from '@/lib/groups/queries'
import { SaveGroupsPrompt } from '@/components/home/save-groups-prompt'
import { getFollowedGroupIds } from '@/lib/follows/queries'
import { isFutureDate, localDayKey } from '@/lib/events/date'
import { parseMonthKey } from '@/lib/events/month'
import { currentMonthPath } from '@/lib/events/comeback-months'
import { getViewerTimeZone } from '@/lib/profiles/timezone'
import { TrackView } from '@/components/analytics/track-view'
import { getT } from '@/lib/i18n/server'

export async function generateMetadata() {
  const t = await getT()
  return {
    title: t('Calendar'),
    description: t('Every k-pop comeback, MV drop, music show and birthday — day by day, in KST.'),
    alternates: { canonical: '/calendar' },
  }
}

/** « Subscribe your groups » avec un compte, sinon l'invitation à en créer un. */
async function CalendarFeedRail() {
  const [{ user }, followed] = await Promise.all([getViewer(), getFollowedGroupIds()])
  if (followed.size === 0) return null
  if (!user) return <SaveGroupsPrompt />
  const supabase = await createClient()
  const { data } = await supabase.from('calendar_feeds').select('token').maybeSingle()
  const feedUrl = data?.token ? `${SITE_URL}/api/ical/${data.token}` : null
  return <CalendarFeed feedUrl={feedUrl} compact />
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; src?: string }>
}) {
  const t = await getT()
  const [sp, timeZone] = await Promise.all([searchParams, getViewerTimeZone()])
  // Le soir du 31 janvier à Paris, il est déjà le 1er février à Séoul : ce mois-ci, c'est le sien.
  const today = localDayKey(new Date().toISOString(), timeZone)
  const month = parseMonthKey(sp.month) ?? parseMonthKey(today.slice(0, 7))!
  const [groups, followedIds, events] = await Promise.all([
    getGroupsCached(),
    getFollowedGroupIds(),
    // Assemblage partagé avec /api/calendar/month (nav de mois client).
    getCalendarMonthEvents(month.year, month.month, timeZone),
  ])
  const followedSlugs = groups.filter((g) => followedIds.has(g.id)).map((g) => g.slug)

  // North-star : /calendar compte comme « calendrier perso »
  // dès que le viewer a ≥1 follow ; « prêt » = ≥1 event FUTUR d'un groupe suivi
  // dans le mois affiché. Dédup 1/jour côté serveur.
  const followedSet = new Set(followedSlugs)
  const hasUpcomingFollowed = events.some(
    (e) => isFutureDate(e.start_at) && slugsOf(e).some((slug) => followedSet.has(slug)),
  )

  return (
    <CalendarFilterProvider
      events={events}
      initialMonth={month}
      followedSlugs={followedSlugs}
      // Rien ne sort au nom d'une telle sous-unité : la filtrer viderait le mois.
      allGroups={groups.filter((g) => !g.part_of).map((g) => ({ slug: g.slug, name: g.name }))}
      timeZone={timeZone}
    >
      {followedSlugs.length > 0 && (
        <TrackView
          event="calendar_opened"
          props={{ surface: 'calendar', ...(sp.src === 'push' ? { src: 'push' } : {}) }}
        />
      )}
      {followedSlugs.length > 0 && hasUpcomingFollowed && (
        <TrackView event="personal_calendar_ready" props={{ surface: 'calendar' }} />
      )}
      <div className="mx-auto w-full max-w-[1400px] px-3 py-4 md:px-4 md:py-6">
        <div className="flex flex-col gap-6 lg:flex-row">
          <LeftRail
            className="order-2 shrink-0 lg:order-1 lg:w-60"
            groupFilter={<GroupFilter />}
            showFilters
            invite
          />
          <div className="order-1 min-w-0 flex-1 space-y-3 lg:order-2">
            <MobileGroupFilter>
              <GroupFilter />
            </MobileGroupFilter>
            <FilterChips />
            <nav aria-label={t('More dates')} className="flex flex-wrap gap-2">
              <Link
                href={currentMonthPath()}
                className="bg-secondary hover:bg-hover inline-flex min-h-10 items-center gap-2 rounded-md px-3 text-xs font-medium transition-colors"
              >
                <Disc3 className="text-teal size-4" aria-hidden />
                {t('Comebacks by month')}
              </Link>
              <Link
                href="/concerts"
                className="bg-secondary hover:bg-hover inline-flex min-h-10 items-center gap-2 rounded-md px-3 text-xs font-medium transition-colors"
              >
                <Ticket className="text-rose size-4" aria-hidden />
                {t('Concerts by country')}
              </Link>
            </nav>
            <CalendarEvents />
          </div>
          {/* Rail contextuel : « Just announced » = events futurs
              triés par date de DÉTECTION — la fraîcheur, que la grille (triée
              par date d'event) ne montre pas. Pas de lien de sortie : la page
              courante est déjà le calendrier. */}
          <Rail className="order-3 lg:w-80">
            <Suspense fallback={<RailSkeleton />}>
              <RailStack>
                {/* Le feed iCal est la boucle de retour la plus robuste du
                    produit — ni permission navigateur, ni PWA installée — et
                    son unique point d'entrée était la 4ᵉ carte de /account
                    (1 abonnement pour 3 comptes). Ici, et seulement pour un
                    connecté qui suit au moins un groupe : le feed est scopé
                    aux follows, il n'a rien à offrir à un compte vide. */}
                <Suspense fallback={null}>
                  <CalendarFeedRail />
                </Suspense>
                <JustAnnouncedBlock />
                {/* Discussions ne rendait rien ici non plus. La grille du mois
                    dit ce qui se passe, jamais qui vient d'arriver. */}
                <RookiesBlock />
              </RailStack>
            </Suspense>
          </Rail>
        </div>
      </div>
    </CalendarFilterProvider>
  )
}
