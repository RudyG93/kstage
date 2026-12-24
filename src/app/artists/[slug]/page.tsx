import { Suspense } from 'react'
import type { Route } from 'next'
import Image from 'next/image'
import { FeedbackDialog } from '@/components/feedback/feedback-dialog'
import Link from '@/components/ui/link'
import { notFound, redirect } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { ArtistHero } from '@/components/group/artist-hero'
import { CollapsibleMvs } from '@/components/group/collapsible-mvs'
import { LinksBar } from '@/components/group/links-bar'
import { MvCard } from '@/components/group/mv-card'
import { PerformanceVideos } from '@/components/mv/other-versions'
import { ClipPoster } from '@/components/events/clip-poster'
import { ComebackPoster } from '@/components/events/comeback-poster'
import { isComeback } from '@/lib/events/hero'
import { MembersGrid } from '@/components/member/members-grid'
import { PageRails } from '@/components/layout/page-rails'
import { getUpcomingConcerts } from '@/lib/events/concerts'
import { TourDates } from '@/components/concerts/tour-dates'
import { QueueRow } from '@/components/events/queue-row'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { FollowButton } from '@/components/follow-button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  getCareerPath,
  getMemberBySlug,
  getMemberSlugById,
  getMembersForGroup,
} from '@/lib/members/queries'
import { StageCard } from '@/components/group/stage-card'
import {
  getGroupMvs,
  getGroupStages,
  getMemberMvs,
  getUpcomingEvents,
  getVideosWithoutMv,
} from '@/lib/events/queries'
import { getUpcomingAnniversaries } from '@/lib/events/anniversaries'
import { getRatingsForEvents } from '@/lib/events/community'
import { getFollowedGroupIds } from '@/lib/follows/queries'
import { faceCrop } from '@/lib/images/cloudinary'
import { groupBannerSrc } from '@/lib/groups/banner'
import { Breadcrumbs } from '@/components/seo/breadcrumbs'
import { getViewerTimeZone } from '@/lib/profiles/timezone'
import { RailStack } from '@/components/rails/rail-stack'
import { DebutClassBlock, SpotlightBlock } from '@/components/rails/discovery-blocks'
import { groupHref } from '@/lib/events/href'
import { useT } from '#i18n'
import { getT } from '@/lib/i18n/server'
import { INTL_LOCALES, type Locale } from '@/lib/i18n/config'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT()
  const { slug } = await params
  const member = await getMemberBySlug(slug)
  if (!member) return { title: t('Artist not found · KStage') }
  const group = member.groups
  const context = group && !group.is_solo ? ` (${group.name})` : ''
  return {
    title: t('{name} — profile & schedule', { name: member.stage_name }),
    description: t('{name} — upcoming events, MVs and profile on KStage.', {
      name: member.stage_name + context,
    }),
    alternates: { canonical: `/artists/${slug}` },
    openGraph: {
      title: t('{name} — profile & schedule', { name: member.stage_name }),
      description: t('{name} on KStage.', { name: member.stage_name + context }),
    },
  }
}

// `members.birthday` est une date calendaire pure ('YYYY-MM-DD' → minuit UTC
// via new Date) : formater en UTC, jamais dans un fuseau — un fuseau négatif
// afficherait la veille ('Asia/Seoul' ne marchait que par chance, +9 > 0).
const formatBirthday = (iso: string, locale: Locale) =>
  new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(iso))

const statusLabel = {
  active: null,
  former: 'Former member',
  pre_debut: 'Pre-debut',
  deceased: 'In memoriam',
} as const

type Member = NonNullable<Awaited<ReturnType<typeof getMemberBySlug>>>
type CareerStep = Awaited<ReturnType<typeof getCareerPath>>[number]

// `currentSlug` : une étape de carrière qui désigne la page COURANTE ne doit
// pas être un lien. C'est le cas de l'étape solo d'un soliste — /groups/<slug>
// redirige vers /artists/<slug>, donc le lien pointait sur lui-même.
function CareerSection({ career, currentSlug }: { career: CareerStep[]; currentSlug: string }) {
  const t = useT()
  if (career.length <= 1) return null
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-medium">{t('Career')}</h2>
      <ul className="space-y-2">
        {career.map((step) => {
          const stepGroupRaw = (step as { groups: unknown }).groups
          const stepGroup = (Array.isArray(stepGroupRaw) ? stepGroupRaw[0] : stepGroupRaw) as {
            slug: string
            artist_slug: string | null
            name: string
            color_hex: string | null
          } | null
          if (!stepGroup) return null
          const label = t(statusLabel[step.status] ?? 'Active')
          const cible = groupHref(stepGroup)
          const soiMeme = cible === `/artists/${currentSlug}`
          return (
            <li key={step.id} className="text-sm">
              <span
                className="mr-2 inline-block size-2 rounded-full align-middle"
                style={{ backgroundColor: stepGroup.color_hex ?? 'var(--muted-foreground)' }}
                aria-hidden
              />
              {soiMeme ? (
                <span className="font-medium">{stepGroup.name}</span>
              ) : (
                <Link href={cible as Route} className="font-medium hover:underline">
                  {stepGroup.name}
                </Link>
              )}
              <span className="text-muted-foreground"> — {label}</span>
              {step.former_reason && (
                <p className="text-muted-foreground mt-0.5 ml-4 text-xs">{step.former_reason}</p>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

type ArtistGroup = {
  id: string
  slug: string
  artist_slug: string | null
  name: string
  color_hex: string | null
  agency: string | null
  image_url: string | null
  is_solo: boolean
  links: Record<string, string> | null
  banner_url: string | null
  banner_yt_url: string | null
  image_landscape: string | null
  debut_date: string | null
}

/** Bouton Follow du hero solo — dépend du viewer, streamé dans le slot (Lot G). */
async function SoloFollow({ group }: { group: ArtistGroup }) {
  const followedIds = await getFollowedGroupIds()
  return (
    <FollowButton groupId={group.id} initialFollowing={followedIds.has(group.id)} iconOnly large />
  )
}

function ArtistBodySkeleton() {
  return (
    <div className="min-h-svh space-y-3" aria-hidden>
      <Skeleton className="h-28 w-full rounded-lg" />
      <Skeleton className="h-40 w-full rounded-lg" />
    </div>
  )
}

/** Corps solo (events, MVs, carrière) — streamé après le hero (Lot G). */
async function SoloBody({ member, group }: { member: Member; group: ArtistGroup }) {
  const t = await getT()
  // timeZone avant le reste : les anniversaires se calculent dans le jour civil
  // du viewer (comme getGroupPageData sur la page groupe).
  const timeZone = await getViewerTimeZone()
  const [dbEvents, stagesRes, mvsRes, performances, career, anniversaries, concerts] =
    await Promise.all([
      getUpcomingEvents({ groupSlug: group.slug, limit: 20 }),
      getGroupStages(group.slug),
      getGroupMvs(group.slug, 48),
      getVideosWithoutMv(group.id),
      getCareerPath(member.id),
      // La page groupe fusionne les anniversaires depuis toujours ; la vue solo,
      // non — et comme /groups/[slug] redirige les solos ici, c'était LEUR seule
      // page. Un soliste sans event programmé affichait « No upcoming events »
      // pendant que le compteur « N upcoming » et le calendrier lui comptaient
      // son anniversaire.
      getUpcomingAnniversaries([group.id], 90, timeZone),
      getUpcomingConcerts({ groupId: group.id }),
    ])
  const events = [...dbEvents, ...anniversaries].sort((a, b) =>
    a.start_at.localeCompare(b.start_at),
  )
  const { rows: stages, total: stageTotal } = stagesRes
  const { rows: mvs, total: mvTotal } = mvsRes
  const ratings = await getRatingsForEvents(mvs.map((m) => m.id))

  // Même tête de page que les groupes : la sortie du moment, jamais répétée dessous.
  const comeback = events.find(isComeback)
  const featuredMv = comeback ? null : mvs[0]
  const gridMvs = featuredMv ? mvs.slice(1) : mvs
  const otherEvents = events.filter((e) => e !== comeback)

  return (
    <>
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

      <Panel>
        <PanelHeader
          label={t('Upcoming')}
          action={{ label: t('Calendar'), href: `/calendar?group=${group.slug}` }}
        />
        {otherEvents.length === 0 ? (
          <p className="text-muted-foreground px-3 py-6 text-center text-sm">
            {t('Nothing scheduled yet.')}
          </p>
        ) : (
          <div className="divide-y">
            {otherEvents.slice(0, 8).map((event) => (
              <QueueRow key={event.id} event={event} timeZone={timeZone} />
            ))}
          </div>
        )}
      </Panel>

      <TourDates concerts={concerts} />

      {gridMvs.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-medium">
            {featuredMv ? t('More MVs ({n})', { n: mvTotal - 1 }) : t('MVs ({n})', { n: mvTotal })}
          </h2>
          <CollapsibleMvs mvs={gridMvs} ratings={ratings} timeZone={timeZone} />
          {mvTotal > mvs.length && (
            <p className="text-muted-foreground text-[11px]">
              {t('Showing the {n} most recent.', { n: mvs.length })}
            </p>
          )}
        </section>
      )}

      <PerformanceVideos videos={performances} timeZone={timeZone} />

      {/* Passages music-show diffusés — même manque que sur la page groupe
          (2026-08-21) : la section events ne montre que l'À VENIR. */}
      {stages.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-medium">{t('Stages ({n})', { n: stageTotal })}</h2>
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

      <CareerSection career={career} currentSlug={member.slug ?? ''} />
      <FeedbackDialog report className="text-xs" />
    </>
  )
}

/** Corps membre (solo releases, carrière, groupmates) — streamé après le header (Lot G).
 * R10 — contenu unique : MVs solo (mv_kind='member', jusque-là jamais affichés)
 * + « groupmates » (les autres membres actifs du groupe) pour que la page ne
 * soit plus un cul-de-sac maigre. Les fetchs indépendants partent ENSEMBLE ;
 * seuls les ratings dépendent des MVs. */
async function MemberBody({ member, group }: { member: Member; group: ArtistGroup | null }) {
  const t = await getT()
  const [memberMvs, groupmatesRaw, career, timeZone, upcoming, stagesRes, groupMvsRes] =
    await Promise.all([
      getMemberMvs(member.id),
      group ? getMembersForGroup(group.id) : Promise.resolve([]),
      getCareerPath(member.id),
      getViewerTimeZone(),
      // La page d'un membre n'affichait AUCUNE date — sur un calendrier de
      // comebacks (audit 2026-08-21). Les deux requêtes existaient déjà, mais
      // n'étaient appelées que par la branche SOLO, soit ~40 pages sur 1 250.
      // Elles portent le nom du GROUPE : ce sont ses dates, pas celles de la
      // personne, et l'intitulé doit le dire.
      group ? getUpcomingEvents({ groupSlug: group.slug, limit: 5 }) : Promise.resolve([]),
      // Les passages music-show couvrent bien plus de monde que l'à-venir :
      // 99 groupes en ont, contre 29 avec un event futur.
      group ? getGroupStages(group.slug, 8) : Promise.resolve(null),
      // Le catalogue du GROUPE : `mv_kind='member'` ne couvre que 17 lignes dans
      // toute la base, donc 527 pages membre n'affichaient aucun clip alors que
      // leur groupe en a des dizaines. Les MV du groupe sont ce que le fan vient
      // chercher sur la page d'un membre, à défaut de contenu solo.
      group ? getGroupMvs(group.slug, 6) : Promise.resolve(null),
    ])
  const stages = stagesRes?.rows ?? []
  const groupMvs = groupMvsRes?.rows ?? []
  // Un seul appel ratings pour les deux grilles (solo + groupe).
  const ratedIds = [...memberMvs, ...groupMvs].map((m) => m.id)
  const memberRatings = ratedIds.length > 0 ? await getRatingsForEvents(ratedIds) : null
  const groupmates = groupmatesRaw.filter((m) => m.id !== member.id && m.status === 'active')

  return (
    <>
      {/* Rendu SEULEMENT si peuplé : un « No upcoming events » s'afficherait sur
          plus de 1 000 pages membres, et le lien vers la page groupe sous le
          titre sert déjà de sortie. */}
      {group && upcoming.length > 0 && (
        <Panel>
          <PanelHeader
            label={t('Upcoming for {name}', { name: group.name })}
            action={{ label: t('Calendar'), href: `/calendar?group=${group.slug}` }}
          />
          <div className="divide-y">
            {upcoming.map((event) => (
              <QueueRow key={event.id} event={event} timeZone={timeZone} />
            ))}
          </div>
        </Panel>
      )}

      {group && stages.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-sm font-medium">
              {t('Recent {name} stages', { name: group.name })}
            </h2>
            <Link
              href={groupHref(group) as Route}
              className="label-data-inline text-primary hover:text-primary/80 text-xs font-semibold transition-colors"
            >
              {t('All →')}
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-[9px] sm:grid-cols-3 md:grid-cols-4">
            {stages.map((stage) => (
              <StageCard key={stage.id} stage={stage} />
            ))}
          </div>
        </section>
      )}

      {memberMvs.length > 0 && (
        <section className="space-y-2">
          <h2 className="label-data">{t('Solo releases')}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {memberMvs.map((mv) => (
              <MvCard key={mv.id} mv={mv} rating={memberRatings?.get(mv.id)} timeZone={timeZone} />
            ))}
          </div>
        </section>
      )}

      {group && groupMvs.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="label-data">{t('{name} music videos', { name: group.name })}</h2>
            <Link
              href={groupHref(group) as Route}
              className="label-data-inline text-primary hover:text-primary/80 text-xs font-semibold transition-colors"
            >
              {t('All →')}
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {groupMvs.map((mv) => (
              <MvCard key={mv.id} mv={mv} rating={memberRatings?.get(mv.id)} timeZone={timeZone} />
            ))}
          </div>
        </section>
      )}

      <CareerSection career={career} currentSlug={member.slug ?? ''} />
      <FeedbackDialog report className="text-xs" />

      {groupmates.length > 0 && group && (
        <section className="space-y-2">
          <h2 className="label-data">{t('{name} members', { name: group.name })}</h2>
          <MembersGrid members={groupmates} groupColorHex={group.color_hex} />
        </section>
      )}
    </>
  )
}

export default async function ArtistPage({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT()
  const { slug } = await params
  // Lot G — invariant soft-404 : les SEULS awaits bloquants sont ce check
  // d'existence (mémoïsé, partagé avec generateMetadata) et la résolution du
  // redirect canonique. notFound()/redirect() tombent AVANT tout streaming.
  const member = await getMemberBySlug(slug)
  if (!member) notFound()

  // Membership historique → redirect 308 vers la canonique (identité actuelle).
  if (member.canonical_id) {
    const canonicalSlug = await getMemberSlugById(member.canonical_id)
    if (canonicalSlug && canonicalSlug !== slug) redirect(`/artists/${canonicalSlug}`)
  }

  // `groups!inner` sur un FK simple → objet (parfois array selon cardinality).
  const groupRaw = (member as { groups: unknown }).groups
  const group = (Array.isArray(groupRaw) ? groupRaw[0] : groupRaw) as ArtistGroup | null

  // ── Artiste solo : même traitement que la page groupe (bandeau, follow, liens,
  // events, MVs via le groupe is_solo). ──────────────────────────────────────
  if (group?.is_solo) {
    const heroSrc = member.photo_url ?? group.image_url
    // Chaîne bannière unifiée (R4-B) — image_url surchargé par heroSrc : pour
    // un solo, la photo du membre est plus représentative que le carré Spotify
    // si la bannière YT manque.
    const bannerSrc = groupBannerSrc({ ...group, image_url: heroSrc })

    return (
      // Rails contextuels (Lot 6) : la vue solo rejoint le patron PageRails
      // des pages détail (R10 « plus de côtés vides ») — le contenu garde sa
      // largeur de lecture max-w-2xl DANS la colonne centrale.
      <PageRails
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
            { name: member.stage_name, path: `/artists/${slug}` },
          ]}
        />
        <div className="mx-auto w-full max-w-2xl px-4 py-6 md:px-0">
          <div className="space-y-6">
            {/* SHELL : hero + fiche depuis la row membre/groupe ; le follow
              (viewer) et le corps (events, MVs, carrière) streament (Lot G). */}
            <ArtistHero
              name={member.stage_name}
              image={bannerSrc}
              follow={
                <Suspense fallback={null}>
                  <SoloFollow group={group} />
                </Suspense>
              }
            />

            <div className="space-y-3">
              {group.agency && <p className="text-muted-foreground text-sm">{group.agency}</p>}
              <LinksBar links={group.links} />
            </div>

            {(member.real_name || member.birthday) && (
              <section className="text-sm">
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                  {member.real_name && (
                    <>
                      <dt className="text-muted-foreground">{t('Real name')}</dt>
                      <dd>{member.real_name}</dd>
                    </>
                  )}
                  {member.birthday && (
                    <>
                      <dt className="text-muted-foreground">{t('Birthday')}</dt>
                      <dd>{formatBirthday(member.birthday, t.locale)}</dd>
                    </>
                  )}
                </dl>
              </section>
            )}

            <Suspense fallback={<ArtistBodySkeleton />}>
              <SoloBody member={member} group={group} />
            </Suspense>
          </div>
        </div>
      </PageRails>
    )
  }

  // ── Membre de groupe : vue centrée membre (inchangée). ─────────────────────
  const color = group?.color_hex ?? '#888'
  const initial = member.stage_name.slice(0, 1).toUpperCase()
  const photoRaw = member.photo_url ?? group?.image_url ?? null
  const photo = photoRaw ? faceCrop(photoRaw, 192, 192) : null
  const statusText = statusLabel[member.status]

  return (
    <PageRails
      // Rail contextuel (Lot 6) : spotlight (sans le groupe de l'artiste
      // courant) + discussions, au lieu du rail générique.
      right={
        <RailStack>
          <SpotlightBlock excludeSlug={group?.slug} />
          <DebutClassBlock debutDate={group?.debut_date} excludeId={group?.id} />
        </RailStack>
      }
    >
      <Breadcrumbs
        trail={[
          { name: t('Home'), path: '/' },
          { name: t('Groups'), path: '/groups' },
          ...(group ? [{ name: group.name, path: groupHref(group) }] : []),
          { name: member.stage_name, path: `/artists/${slug}` },
        ]}
      />
      <div className="space-y-6 px-4 md:px-0">
        {/* SHELL : header + fiche depuis la row membre ; le corps (solo
            releases, carrière, groupmates) streame (Lot G). */}
        <header className="flex items-start gap-4">
          <div className="bg-muted relative size-24 shrink-0 overflow-hidden rounded-xl">
            {photo ? (
              <Image src={photo} alt="" fill unoptimized sizes="96px" className="object-cover" />
            ) : (
              <div
                className="flex h-full w-full items-center justify-center"
                style={{ background: `linear-gradient(135deg, ${color} 0%, ${color}33 100%)` }}
                aria-hidden
              >
                <span className="text-4xl font-bold text-white/90 drop-shadow-sm">{initial}</span>
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold tracking-tight">{member.stage_name}</h1>
            {group && (
              <p className="text-muted-foreground mt-0.5 text-sm">
                <Link href={groupHref(group) as Route} className="hover:underline">
                  {group.name}
                </Link>
              </p>
            )}
            {statusText && (
              <Badge variant="outline" className="mt-2">
                {t(statusText)}
              </Badge>
            )}
            {/* Réseaux du membre (R8) — Instagram, Weverse… via le LinksBar. */}
            <div className="mt-2">
              <LinksBar links={member.links as Record<string, string> | null} compact />
            </div>
          </div>
        </header>

        <section className="space-y-2 text-sm">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            {member.real_name && (
              <>
                <dt className="text-muted-foreground">{t('Real name')}</dt>
                <dd>{member.real_name}</dd>
              </>
            )}
            {member.birthday && (
              <>
                <dt className="text-muted-foreground">{t('Birthday')}</dt>
                <dd>{formatBirthday(member.birthday, t.locale)}</dd>
              </>
            )}
            {member.position && (
              <>
                <dt className="text-muted-foreground">{t('Position')}</dt>
                <dd>{member.position}</dd>
              </>
            )}
            {member.former_reason && (
              <>
                <dt className="text-muted-foreground">{t('Status')}</dt>
                <dd>{member.former_reason}</dd>
              </>
            )}
          </dl>
        </section>

        <Suspense fallback={<ArtistBodySkeleton />}>
          <MemberBody member={member} group={group} />
        </Suspense>
      </div>
    </PageRails>
  )
}
