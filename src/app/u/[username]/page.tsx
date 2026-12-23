import { Suspense } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from '@/components/ui/link'
import Image from 'next/image'
import { Settings } from 'lucide-react'
import { Avatar } from '@/components/avatar'
import { GroupCard } from '@/components/groups/group-card'
import { MvsGrid } from '@/components/group/mvs-grid'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { ProfileAvatar } from '@/components/profile/profile-avatar'
import { ProfilePicker, type PickerItem } from '@/components/profile/profile-picker'
import { ProfileStats } from '@/components/profile/profile-stats'
import { PushBell } from '@/components/notifications/push-bell'
import { buttonVariants } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { getViewer } from '@/lib/supabase/viewer'
import { getProfileByUsername, getProfileStats } from '@/lib/profiles/queries'
import { setBias, setFavoriteGroup } from '@/lib/profiles/actions'
import { getAllMembers } from '@/lib/members/queries'
import { getGroupFollowCounts, getGroups, type GroupSummary } from '@/lib/groups/queries'
import { getFollowedGroupIds } from '@/lib/follows/queries'
import { getLikedMvs } from '@/lib/events/queries'
import { getRatingsForEvents, getUserRatings } from '@/lib/events/community'
import { extractYouTubeId } from '@/lib/events/youtube-id'
import { monthYear, shortDate } from '@/lib/events/date'
import { getViewerTimeZone } from '@/lib/profiles/timezone'
import { displaySongTitle } from '@/lib/events/title'
import { isAdmin } from '@/lib/auth/admin'
import { getPendingSuggestionsCount } from '@/lib/suggestions/queries'
import { getT } from '@/lib/i18n/server'

const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

type Profile = NonNullable<Awaited<ReturnType<typeof getProfileByUsername>>>

/** Avatar du header — l'owner reçoit la version uploadable ; le fallback du
 * slot est l'Avatar statique identique (64px, zéro shift) pendant la
 * résolution du viewer (Lot G). */
async function HeaderAvatar({ profile }: { profile: Profile }) {
  const { user } = await getViewer()
  if (user?.id !== profile.id) {
    return (
      <Avatar username={profile.username ?? undefined} avatarUrl={profile.avatar_url} size={64} />
    )
  }
  return (
    <ProfileAvatar
      email={user.email ?? null}
      username={profile.username}
      avatarUrl={profile.avatar_url}
    />
  )
}

/** Actions owner du header (Admin, cloche push, réglages) — dépendent du
 * viewer, streamées dans leur slot (fallback null, Lot G). */
async function OwnerActions({ profile }: { profile: Profile }) {
  const t = await getT()
  const { user } = await getViewer()
  if (user?.id !== profile.id) return null
  const admin = isAdmin(user.email)
  const pendingCount = admin ? await getPendingSuggestionsCount() : 0
  return (
    <div className="flex shrink-0 items-center gap-1">
      {admin && (
        <Link href="/admin" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
          Admin{pendingCount > 0 ? ` (${pendingCount})` : ''}
        </Link>
      )}
      <PushBell />
      <Link
        href="/account"
        aria-label={t('Account settings')}
        className="text-muted-foreground hover:text-foreground hover:bg-hover focus-visible:ring-ring/50 inline-flex size-9 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-2"
      >
        <Settings className="size-5" aria-hidden />
      </Link>
    </div>
  )
}

function ProfileBodySkeleton() {
  return (
    <div className="min-h-svh space-y-3" aria-hidden>
      <Skeleton className="h-16 w-full rounded-lg" />
      <Skeleton className="h-40 w-full rounded-lg" />
      <Skeleton className="h-48 w-full rounded-lg" />
    </div>
  )
}

/** Corps du profil (stats, pickers, notes, liked MVs, followed groups) —
 * streamé après le header (Lot G). */
async function ProfileBody({ profile }: { profile: Profile }) {
  const t = await getT()
  const { user } = await getViewer()
  const isOwner = user?.id === profile.id

  const [stats, likedMvs, userRatings, timeZone] = await Promise.all([
    getProfileStats(profile.id),
    getLikedMvs(profile.id, 30),
    getUserRatings(profile.id, 8),
    getViewerTimeZone(),
  ])
  const ratings = await getRatingsForEvents(likedMvs.map((m) => m.id))

  const bias = one(profile.bias)
  const favorite = one(profile.favorite)

  let memberItems: PickerItem[] = []
  let groupItems: PickerItem[] = []
  let followedGroups: GroupSummary[] = []
  if (isOwner && user) {
    const [members, groups, followedIds, followCount] = await Promise.all([
      getAllMembers(),
      getGroups(),
      getFollowedGroupIds(),
      getGroupFollowCounts(),
    ])
    memberItems = members.map((m) => ({
      id: m.id,
      name: m.stage_name,
      avatar: m.photo_url,
      subtitle: one(m.groups)?.name,
    }))
    groupItems = groups.map((g) => ({ id: g.id, name: g.name, avatar: g.image_url }))
    followedGroups = groups
      .filter((g) => followedIds.has(g.id))
      .sort(
        (a, b) =>
          (followCount.get(b.id) ?? 0) - (followCount.get(a.id) ?? 0) ||
          a.name.localeCompare(b.name),
      )
  }

  return (
    <>
      {stats && (
        <ProfileStats
          following={stats.followed}
          rated={stats.rated}
          avg={userRatings.avg}
          likes={stats.liked}
        />
      )}

      {isOwner && (
        <div className="flex gap-3">
          <ProfilePicker
            label={t('Bias')}
            current={bias ? { name: bias.stage_name, avatar: bias.photo_url } : null}
            items={memberItems}
            onSelect={setBias}
          />
          <ProfilePicker
            label={t('Favorite')}
            current={favorite ? { name: favorite.name, avatar: favorite.image_url } : null}
            items={groupItems}
            onSelect={setFavoriteGroup}
          />
        </div>
      )}

      {/* Dernières notes (§7.8.4). */}
      {userRatings.recent.length > 0 && (
        <Panel>
          <PanelHeader label={isOwner ? t('Your recent ratings') : t('Recent ratings')} />
          <div className="divide-y">
            {userRatings.recent.map((r, i) => {
              const videoId = extractYouTubeId(r.sourceUrl)
              const thumb = videoId ? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` : null
              return (
                <Link
                  key={i}
                  href={r.eventSlug ? `/mv/${r.eventSlug}` : '/mvs'}
                  className="hover:bg-secondary/60 flex min-h-[44px] items-center gap-2.5 px-3 py-1.5 transition-colors"
                >
                  {thumb ? (
                    <Image
                      src={thumb}
                      alt=""
                      width={50}
                      height={28}
                      unoptimized
                      className="h-7 w-[50px] shrink-0 rounded-sm object-cover"
                      aria-hidden
                    />
                  ) : (
                    <span className="bg-muted h-7 w-[50px] shrink-0 rounded-sm" aria-hidden />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold">
                      {displaySongTitle(r.eventTitle, r.groupName ?? undefined)}
                    </span>
                    <span className="text-muted-foreground block truncate text-[11px]">
                      {r.groupName} · {shortDate(r.createdAt, t.locale, 'UTC')}
                    </span>
                  </span>
                  <span className="tabular bg-amber/15 text-amber shrink-0 rounded-[4px] px-1.5 py-0.5 text-xs font-bold">
                    {r.score}
                  </span>
                </Link>
              )
            })}
          </div>
        </Panel>
      )}

      {/* Ordre voulu (retour Rudy 2026-07-17) : ratings → Liked MVs → Followed groups. */}
      <section className="space-y-2">
        <h2 className="label-data">{t('Liked MVs')}</h2>
        {likedMvs.length === 0 ? (
          <EmptyState
            title={t('No liked MVs yet')}
            description={
              isOwner
                ? t('Tap the heart on a music video to keep it here.')
                : t('This user hasn’t liked any MV yet.')
            }
            action={isOwner ? { label: t('Explore MVs'), href: '/mvs' } : undefined}
          />
        ) : (
          <MvsGrid mvs={likedMvs} ratings={ratings} timeZone={timeZone} />
        )}
      </section>

      {isOwner && followedGroups.length > 0 && (
        <section className="space-y-2">
          <h2 className="label-data">{t('Followed groups ({n})', { n: followedGroups.length })}</h2>
          <div className="grid grid-cols-3 gap-[9px] sm:grid-cols-4">
            {followedGroups.map((g) => (
              <GroupCard key={g.id} group={g} isFollowing timeZone={timeZone} />
            ))}
          </div>
        </section>
      )}
    </>
  )
}

/**
 * Seule page publique de l'app sans `metadata` : les profils héritaient du
 * titre par défaut (« KStage — your k-pop calendar ») et étaient INDEXABLES.
 * Deux pages MV exposent déjà un `href="/u/…"` en SSR, donc le crawl y arrive.
 *
 * `noindex` assumé : les features sociales sont gelées, un profil n'a rien à
 * apporter en SERP tant qu'il n'y a pas de communauté. `follow: true` laisse
 * le crawler ressortir par les liens de la page.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>
}): Promise<Metadata> {
  const { username } = await params
  return {
    title: `@${username}`,
    alternates: { canonical: `/u/${username}` },
    robots: { index: false, follow: true },
  }
}

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const t = await getT()
  const { username } = await params
  // Lot G — invariant soft-404 : le SEUL await bloquant est ce check
  // d'existence. notFound() tombe AVANT tout streaming.
  const profile = await getProfileByUsername(decodeURIComponent(username))
  if (!profile) notFound()

  return (
    <div className="mx-auto w-full max-w-3xl px-3 py-4 md:px-4 md:py-6">
      <div className="space-y-3">
        {/* SHELL : identité (§7.8.2) depuis la row profile — avatar 64 ring
            primary, @user, fan since. Les morceaux dépendant du viewer (avatar
            uploadable owner, actions owner) streament dans leurs slots (Lot G).
            `flex` sur le wrapper : sans lui l'avatar (inline) laissait un
            interstice de baseline → ring décentré (retour Rudy 2026-07-12).
            Taille unifiée 64 owner/visiteur (l'owner rendait 112 dans un ring
            calibré 64). */}
        <header className="flex items-center gap-4">
          <div className="ring-primary flex shrink-0 rounded-full ring-2 ring-offset-2 ring-offset-[var(--page)]">
            <Suspense
              fallback={
                <Avatar
                  username={profile.username ?? undefined}
                  avatarUrl={profile.avatar_url}
                  size={64}
                />
              }
            >
              <HeaderAvatar profile={profile} />
            </Suspense>
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-heading truncate text-xl font-extrabold tracking-[-0.01em]">
              {profile.username ?? t('User')}
            </h1>
            <p className="text-muted-foreground mt-0.5 text-xs">
              {t('Fan since {date}', { date: monthYear(profile.created_at, t.locale) })}
            </p>
          </div>
          <Suspense fallback={null}>
            <OwnerActions profile={profile} />
          </Suspense>
        </header>

        <Suspense fallback={<ProfileBodySkeleton />}>
          <ProfileBody profile={profile} />
        </Suspense>

        {/* Bloc Settings supprimé (R4-G) : l'écrou du header de page mène à
            /account et le toggle thème vit dans le header du site (mobile
            inclus depuis R4-G). */}
      </div>
    </div>
  )
}
