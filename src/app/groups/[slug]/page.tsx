import { cache, Suspense } from 'react'
import type { Metadata, Route } from 'next'
import { FeedbackDialog } from '@/components/feedback/feedback-dialog'
import Link from '@/components/ui/link'
import { Trophy } from 'lucide-react'
import { notFound, redirect } from 'next/navigation'
import { EmptyState } from '@/components/ui/empty-state'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { Skeleton } from '@/components/ui/skeleton'
import { FollowButton } from '@/components/follow-button'
import { getUpcomingConcerts } from '@/lib/events/concerts'
import { TourDates } from '@/components/concerts/tour-dates'
import { getDiscs } from '@/lib/discs/queries'
import { Discography } from '@/components/group/discography'
import { QueueRow } from '@/components/events/queue-row'
import { ArtistHero } from '@/components/group/artist-hero'
import { StatsStrip, type StatCell } from '@/components/group/stats-strip'
import { MvCard } from '@/components/group/mv-card'
import { PerformanceVideos } from '@/components/mv/other-versions'
import { ClipPoster } from '@/components/events/clip-poster'
import { ComebackPoster } from '@/components/events/comeback-poster'
import { foldEvents } from '@/lib/events/grouping'
import { isComeback } from '@/lib/events/hero'
import { MembersGrid } from '@/components/member/members-grid'
import { getGroupBySlug, getGroupFollowCounts } from '@/lib/groups/queries'
import { getFamily } from '@/lib/groups/sub-units'
import { StageCard } from '@/components/group/stage-card'
import { SubUnits } from '@/components/group/sub-units'
import {
  getUpcomingEvents,
  getGroupMvs,
  getUnitMvs,
  getVideosWithoutMv,
  getGroupStages,
  getLastReleaseForGroup,
  getLatestShowWin,
} from '@/lib/events/queries'
import { getUpcomingAnniversaries } from '@/lib/events/anniversaries'
import { getRatingsForEvents } from '@/lib/events/community'
import { getFollowedGroupIds } from '@/lib/follows/queries'
import { getMembersForGroup, getSoloMemberSlugByGroupId } from '@/lib/members/queries'
import { eventDDay, isFutureDate, monthYear } from '@/lib/events/date'
import { getViewerTimeZone } from '@/lib/profiles/timezone'
import { groupBannerSrc } from '@/lib/groups/banner'
import { JsonLd } from '@/components/seo/json-ld'
import { Breadcrumbs } from '@/components/seo/breadcrumbs'
import { SHOW_ID_BY_TITLE } from '@/lib/scrapers/music-shows/types'
import { PageRails } from '@/components/layout/page-rails'
import { RailStack } from '@/components/rails/rail-stack'
import { DebutClassBlock, SpotlightBlock } from '@/components/rails/discovery-blocks'
import { getViewer } from '@/lib/supabase/viewer'
import { SITE_URL } from '@/lib/site'
import { compactNumber } from '@/lib/utils'
import { getT } from '@/lib/i18n/server'
import { ordinal } from '@/lib/i18n/ordinal'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const t = await getT()
  const { slug } = await params
  const group = await getGroupBySlug(slug)
  if (!group) return {}
  const title = t('{name} — comebacks & schedule', { name: group.name })
  const description = t(
    'Upcoming events, comebacks, MVs and member birthdays for {name} on KStage.',
    { name: group.name },
  )
  return {
    title,
    description,
    alternates: { canonical: `/groups/${slug}` },
    openGraph: { title: `${title} · KStage`, description, url: `/groups/${slug}` },
    // Pré-debut (R4-I) : page atteignable (calendrier/follow) mais hors index
    // tant que le groupe n'a pas de contenu — cohérent avec le page-pruning.
    // + tier `candidate` (Phase 3 Lot 2) : identité encore ambiguë → jamais
    // indexée (audit §4.1 « Non ou noindex »), sitemap aligné.
    ...(isFutureDate(group.debut_date) || group.confidence === 'candidate'
      ? { robots: { index: false, follow: true } }
      : {}),
  }
}

type Group = NonNullable<Awaited<ReturnType<typeof getGroupBySlug>>>

/** Ses clips, et ceux qu'une sous-unité a sortis sur la page de son groupe. */
async function getOwnMvs(slug: string, groupId: string) {
  const [own, { self }] = await Promise.all([getGroupMvs(slug, 48), getFamily(groupId)])
  if (!self) return own
  const shared = await getUnitMvs(self.main.id, self.unit)
  const rows = [...own.rows, ...shared].sort((a, b) => b.start_at.localeCompare(a.start_at))
  return { rows, total: own.total + shared.length }
}

// Données du corps de page, partagées entre les sections streamées (chip
// comeback du hero, stats, listes) — cache() dédoublonne par args (Lot G).
const getGroupPageData = cache(async (slug: string, groupId: string) => {
  const timeZone = await getViewerTimeZone()
  const [
    dbEvents,
    stages,
    anniversaries,
    mvs,
    performances,
    members,
    followCounts,
    concerts,
    discs,
  ] = await Promise.all([
    getUpcomingEvents({ groupSlug: slug, limit: 20 }),
    getGroupStages(slug),
    getUpcomingAnniversaries([groupId], 90, timeZone),
    getOwnMvs(slug, groupId),
    getVideosWithoutMv(groupId),
    getMembersForGroup(groupId),
    getGroupFollowCounts(),
    getUpcomingConcerts({ groupId }),
    getDiscs(groupId),
  ])
  // Anniversaires des membres fusionnés au flux : une page groupe sans event
  // programmé n'est pas un dead-end (contenu plancher P0.6).
  const events = foldEvents(
    [...dbEvents, ...anniversaries].sort((a, b) => a.start_at.localeCompare(b.start_at)),
  )
  return {
    timeZone,
    events,
    stages: stages.rows,
    stageTotal: stages.total,
    mvs: mvs.rows,
    mvTotal: mvs.total,
    performances,
    members,
    followCounts,
    concerts,
    discs,
  }
})

/** Chip « Comeback D-x » du hero — dépend des events, streamé dans le slot. */
async function ComebackTag({ group }: { group: Group }) {
  const t = await getT()
  const { events, timeZone } = await getGroupPageData(group.slug, group.id)
  const nextComeback = events.find((e) => e.type === 'mv' || e.type === 'release')
  if (!nextComeback) return null
  return (
    <span className="label-data-inline bg-page/75 text-primary rounded-[4px] px-1.5 py-0.5 text-[11px]">
      {t('Comeback {dday}', { dday: eventDDay(nextComeback, timeZone, t) })}
    </span>
  )
}

/** « Groupe », ou « Sous-unité de tripleS », qui y mène. */
async function KindTag({ groupId }: { groupId: string }) {
  const [t, { self }] = await Promise.all([getT(), getFamily(groupId)])
  const chip = 'label-data-inline bg-page/75 rounded-[4px] px-1.5 py-0.5 text-[11px]'
  if (!self) return <span className={chip}>{t('Group')}</span>
  return (
    <Link href={`/groups/${self.main.slug}`} className={`${chip} tap-target hover:bg-page`}>
      {t('Sub-unit of {name}', { name: self.main.name })}
    </Link>
  )
}

/** Méta du hero : la partie statique s'affiche direct, le compte de membres
 * la complète au stream (fallback = agency · debut seuls). */
async function HeroMeta({ group, staticMeta }: { group: Group; staticMeta: string | null }) {
  const t = await getT()
  const { members } = await getGroupPageData(group.slug, group.id)
  const activeCount = members.filter((m) => m.status === 'active').length
  const parts = [
    staticMeta,
    activeCount > 0 ? t.count(activeCount, '{n} member', '{n} members') : null,
  ].filter(Boolean)
  return <>{parts.join(' · ') || null}</>
}

/** Bouton Follow du hero — dépend du viewer, streamé dans le slot. */
async function GroupFollow({ group }: { group: Group }) {
  const [followedIds, { self }] = await Promise.all([getFollowedGroupIds(), getFamily(group.id)])
  // Tout sort au nom de tripleS : suivre « Moon » ne préviendrait jamais de rien.
  const target = group.part_of && self ? self.main : null
  return (
    <FollowButton
      groupId={target?.id ?? group.id}
      groupName={target?.name}
      initialFollowing={followedIds.has(target?.id ?? group.id)}
      pill
    />
  )
}

function GroupBodySkeleton() {
  return (
    <div className="min-h-svh space-y-3" aria-hidden>
      <Skeleton className="h-14 w-full rounded-lg" />
      <Skeleton className="h-28 w-full rounded-lg" />
      <Skeleton className="h-40 w-full rounded-lg" />
    </div>
  )
}

/** `/show/m-countdown/2026-08-20` depuis une row show_episodes. */
function episodeHrefOf(win: { show_title: string; kst_day: string }): string {
  return `/show/${SHOW_ID_BY_TITLE[win.show_title] ?? ''}/${win.kst_day}`
}

/** 1st, 2nd, 3rd, 4th… — 11/12/13 font exception. */
/** En dessous, une moyenne n'est pas une information : c'est l'avis d'une
    personne présenté comme un score (2 notes en base au 2026-08-22). */
const MIN_VOTES_FOR_AVG = 3
/** « 3 followers » sur Seventeen dit surtout que personne n'est là. */
const MIN_FOLLOWERS_SHOWN = 50

/** Corps (stats, membres, events, MVs) — streamé après le hero (Lot G). */
async function GroupBody({ group }: { group: Group }) {
  const t = await getT()
  const [pageData, { profile: viewerProfile }, lastDrop, latestWin, { units }] = await Promise.all([
    getGroupPageData(group.slug, group.id),
    getViewer(),
    getLastReleaseForGroup(group.id),
    getLatestShowWin(group.id),
    getFamily(group.id),
  ])
  const { timeZone, events, stages, stageTotal, mvs, mvTotal, performances } = pageData
  const { members, followCounts, concerts, discs } = pageData
  // Seule à attendre les clips : elle a besoin de leur liste.
  const ratings = await getRatingsForEvents(mvs.map((m) => m.id))
  // La sortie du moment, en tête : la prochaine si elle est annoncée, sinon la
  // dernière. Le clip à l'affiche n'est pas répété dans la grille.
  const comeback = events.find(isComeback)
  const featuredMv = comeback ? null : mvs[0]
  const gridMvs = featuredMv ? mvs.slice(1) : mvs
  const otherEvents = events.filter((e) => e !== comeback)

  const slug = group.slug
  const activeMembers = members.filter((m) => m.status === 'active')
  // Décédés : section « In memoriam » dédiée (jamais rangés sous « Former » ni
  // grisés). Le compteur « Members » reste sur les actifs seuls.
  const memorialMembers = members.filter((m) => m.status === 'deceased')
  const inactiveMembers = members.filter((m) => m.status !== 'active' && m.status !== 'deceased')

  const biasMemberId = viewerProfile?.bias_member_id ?? null

  const links = group.links as Record<string, string> | null
  const followers = followCounts.get(group.id) ?? 0

  // Avg score du catalogue MV (moyenne pondérée par le nombre de votes).
  let weightedSum = 0
  let totalVotes = 0
  for (const { avg, count } of ratings.values()) {
    weightedSum += avg * count
    totalVotes += count
  }
  const avgScore = totalVotes >= MIN_VOTES_FOR_AVG ? weightedSum / totalVotes : null

  // Cellules de la strip : uniquement celles qui ont une valeur. Un « 0
  // Followers » ou un « — Avg score » sur Seventeen dit au premier visiteur
  // que personne n'est là — la règle du BACKLOG (« un compteur à zéro est une
  // anti-preuve sociale ») vaut aussi pour les surfaces déjà livrées.
  //
  // Fuseau du VIEWER, comme les dates des vignettes MV juste en dessous : en
  // KST, une sortie du 1er mars à 00:00 s'affichait « MAR » ici et « FEB »
  // sur la carte, pour le même clip.
  const stats: StatCell[] = []
  // Sans comeback annoncé, l'affiche dit déjà quand le dernier clip est sorti.
  if (lastDrop && comeback)
    stats.push({ value: monthYear(lastDrop, t.locale, timeZone), label: t('Last drop') })
  if (avgScore !== null) stats.push({ value: avgScore.toFixed(1), label: t('Avg score') })
  if (followers >= MIN_FOLLOWERS_SHOWN)
    stats.push({ value: compactNumber(followers, t.locale), label: t('Followers') })

  return (
    <div className="space-y-3 px-3 md:px-0">
      {comeback ? (
        <ComebackPoster
          event={comeback}
          label={t('Next comeback')}
          latestMvUrl={mvs[0]?.source_url}
          timeZone={timeZone}
          size="feature"
        />
      ) : (
        featuredMv && (
          <ClipPoster mv={featuredMv} label={t('Latest clip')} timeZone={timeZone} size="feature" />
        )
      )}

      <StatsStrip stats={stats} links={links} />

      {/* Dernière victoire en music show — la monnaie du fandom, et la seule
          donnée de la page qui vienne d'une source tierce sourcée. Une ligne,
          pas un compteur cumulé : le rang est celui de Wikipedia. */}
      {latestWin?.winner_nth != null && (
        <Link
          href={episodeHrefOf(latestWin) as Route}
          className="border-amber/25 bg-amber/[0.06] hover:border-amber/50 flex items-center gap-2.5 rounded-lg border px-3 py-2 transition-colors"
        >
          <Trophy className="text-amber size-4 shrink-0" strokeWidth={2} aria-hidden />
          <span className="min-w-0 flex-1 truncate text-xs">
            <span className="font-semibold">
              {t('{nth} win on {show}', {
                nth: ordinal(latestWin.winner_nth, t.locale),
                show: latestWin.show_title,
              })}
            </span>
            {latestWin.winner_song && (
              <span className="text-muted-foreground"> · {latestWin.winner_song}</span>
            )}
          </span>
          <span className="tabular text-muted-foreground shrink-0 text-[11px]">
            {monthYear(`${latestWin.kst_day}T00:00:00Z`, t.locale, 'UTC')}
          </span>
        </Link>
      )}

      {/* Ordre Members > Former > Upcoming > MVs (retours Rudy 2026-07-12
          et 13) : les visages d'abord — anciens membres juste sous les
          actuels, pas relégués en fond de page. */}
      {activeMembers.length > 0 && (
        <section className="space-y-2">
          <h2 className="label-data">{t('Members ({n})', { n: activeMembers.length })}</h2>
          <MembersGrid
            members={activeMembers}
            groupColorHex={group.color_hex}
            biasMemberId={biasMemberId}
          />
        </section>
      )}

      {memorialMembers.length > 0 && (
        <section className="space-y-2">
          <h2 className="label-data">{t('In memoriam')}</h2>
          <MembersGrid members={memorialMembers} groupColorHex={group.color_hex} />
        </section>
      )}

      {inactiveMembers.length > 0 && (
        <section className="space-y-2">
          <h2 className="label-data">{t('Former & pre-debut')}</h2>
          <MembersGrid members={inactiveMembers} groupColorHex={group.color_hex} />
        </section>
      )}

      <SubUnits units={units} />

      {/* Events */}
      {(otherEvents.length > 0 || !group.part_of) && (
        <Panel>
          {/* Contribute retiré (R4-E) : signaler une donnée manquante passe
            par le widget Feedback du footer (catégorie Data). Lien
            Calendar au niveau du header (R5) — plus de ligne footer. */}
          <PanelHeader
            label={t('Upcoming')}
            action={{ label: t('Calendar'), href: `/calendar?group=${slug}` }}
          />
          {otherEvents.length === 0 ? (
            <div className="p-3">
              <EmptyState
                title={t('No upcoming events')}
                description={t(
                  'Nothing scheduled yet. Browse this group’s MVs below, or check the calendar.',
                )}
                action={{ label: t('Open calendar'), href: `/calendar?group=${slug}` }}
              />
            </div>
          ) : (
            <div className="divide-y">
              {otherEvents.slice(0, 8).map((event) => (
                <QueueRow key={event.id} event={event} timeZone={timeZone} />
              ))}
            </div>
          )}
        </Panel>
      )}

      <TourDates concerts={concerts} />

      <Discography artist={group.name} discs={discs} />

      {/* MVs : grille complète (fin du rail horizontal + « See more » —
          la place existe, autant tout montrer ; retour Rudy 2026-07-12). */}
      {gridMvs.length > 0 && (
        <section className="space-y-2">
          <h2 className="label-data">
            {featuredMv ? t('More MVs ({n})', { n: mvTotal - 1 }) : t('MVs ({n})', { n: mvTotal })}
          </h2>
          <div className="grid grid-cols-2 gap-[9px] sm:grid-cols-3 md:grid-cols-4">
            {gridMvs.map((mv) => (
              <MvCard key={mv.id} mv={mv} rating={ratings.get(mv.id)} timeZone={timeZone} />
            ))}
          </div>
          {/* Le compteur dit le total, la grille est plafonnée : le dire, plutôt
              que de laisser croire que la page montre tout. */}
          {mvTotal > mvs.length && (
            <p className="text-muted-foreground text-[11px]">
              {t('Showing the {n} most recent.', { n: mvs.length })}
            </p>
          )}
        </section>
      )}

      <PerformanceVideos videos={performances} timeZone={timeZone} />

      {/* Passages music-show diffusés (2026-08-21). Ces lignes existaient sans
          surface : la page ne montrait que l'À VENIR, donc une scène diffusée
          n'était atteignable que par le calendrier, à la bonne date — IDID
          avait 24 passages, tous avec vidéo, et une page qui semblait vide. */}
      {stages.length > 0 && (
        <section className="space-y-2">
          <h2 className="label-data">{t('Stages ({n})', { n: stageTotal })}</h2>
          <div className="grid grid-cols-2 gap-[9px] sm:grid-cols-3 md:grid-cols-4">
            {stages.map((stage) => (
              <StageCard key={stage.id} stage={stage} />
            ))}
          </div>
          {stageTotal > stages.length && (
            <p className="text-muted-foreground text-[11px]">
              {t('Showing the {n} most recent.', { n: stages.length })}
            </p>
          )}
        </section>
      )}

      {events.length >= 20 && (
        <Link
          href={`/calendar?group=${slug}`}
          className="text-muted-foreground hover:text-foreground inline-block text-xs underline underline-offset-4"
        >
          {t('See all on calendar')}
        </Link>
      )}

      <FeedbackDialog report className="pt-2 text-xs" />
    </div>
  )
}

export default async function GroupPage({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT()
  const { slug } = await params
  // Lot G — invariant soft-404 : le SEUL await bloquant est ce check
  // d'existence (mémoïsé, partagé avec generateMetadata) + le redirect solo.
  // notFound()/redirect() tombent AVANT tout streaming.
  const group = await getGroupBySlug(slug)
  if (!group) notFound()

  if (group.is_solo) {
    const memberSlug = await getSoloMemberSlugByGroupId(group.id)
    if (memberSlug) redirect(`/artists/${memberSlug}`)
  }

  // Hero : chaîne bannière unifiée (R4-B) — banner_yt_url (2560px, rafraîchie
  // par les labels à chaque ère) remplace le hqdefault 480px flou du dernier
  // MV et les fanarts TheAudioDB figés.
  const bannerSrc = groupBannerSrc(group)
  const links = group.links as Record<string, string> | null
  const debutYear = group.debut_date ? new Date(group.debut_date).getUTCFullYear() : null
  const staticMeta =
    [group.agency, debutYear ? t('debut {year}', { year: debutYear }) : null]
      .filter(Boolean)
      .join(' · ') || null

  return (
    <PageRails
      // Rail contextuel (Lot 6) : spotlight (sans le groupe courant — jamais
      // de lien vers soi-même) + discussions, au lieu du rail générique.
      right={
        <RailStack>
          <SpotlightBlock excludeSlug={group.slug} />
          <DebutClassBlock debutDate={group.debut_date} excludeId={group.id} />
        </RailStack>
      }
    >
      <Breadcrumbs
        trail={[
          { name: t('Home'), path: '/' },
          { name: t('Groups'), path: '/groups' },
          { name: group.name, path: `/groups/${group.slug}` },
        ]}
      />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'MusicGroup',
          name: group.name,
          url: `${SITE_URL}/groups/${group.slug}`,
          genre: 'K-pop',
          ...(group.image_url ? { image: group.image_url } : {}),
          ...(group.debut_date ? { foundingDate: group.debut_date } : {}),
          ...(links && Object.values(links).length > 0 ? { sameAs: Object.values(links) } : {}),
        }}
      />
      <div className="space-y-3">
        {/* SHELL : le hero peint immédiatement depuis la row groupe ; les
            morceaux dépendants (chip comeback, méta complète, follow) streament
            dans leurs slots (Lot G). */}
        <ArtistHero
          name={group.name}
          image={bannerSrc}
          colorHex={group.color_hex}
          tags={
            <>
              <Suspense fallback={null}>
                <KindTag groupId={group.id} />
              </Suspense>
              {isFutureDate(group.debut_date) && (
                <span className="label-data-inline bg-page/75 text-primary rounded-[4px] px-1.5 py-0.5 text-[11px]">
                  {t('Pre-debut')}
                </span>
              )}
              {group.disbanded_on && (
                <span className="label-data-inline bg-page/75 text-muted-foreground rounded-[4px] px-1.5 py-0.5 text-[11px]">
                  {t('Disbanded {year}', { year: new Date(group.disbanded_on).getUTCFullYear() })}
                </span>
              )}
              {group.on_hiatus && !group.disbanded_on && (
                <span className="label-data-inline bg-page/75 text-muted-foreground rounded-[4px] px-1.5 py-0.5 text-[11px]">
                  {t('On hiatus')}
                </span>
              )}
              <Suspense fallback={null}>
                <ComebackTag group={group} />
              </Suspense>
            </>
          }
          meta={
            <Suspense fallback={staticMeta}>
              <HeroMeta group={group} staticMeta={staticMeta} />
            </Suspense>
          }
          follow={
            <Suspense fallback={null}>
              <GroupFollow group={group} />
            </Suspense>
          }
        />

        <Suspense fallback={<GroupBodySkeleton />}>
          <GroupBody group={group} />
        </Suspense>
      </div>
    </PageRails>
  )
}
