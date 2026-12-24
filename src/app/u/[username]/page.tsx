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
import { ProfilePicker } from '@/components/profile/profile-picker'
import { ProfileStats } from '@/components/profile/profile-stats'
import { PushBell } from '@/components/notifications/push-bell'
import { buttonVariants } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { getViewer } from '@/lib/supabase/viewer'
import { getProfileByUsername, getProfileStats } from '@/lib/profiles/queries'
import { setBias, setFavoriteGroup } from '@/lib/profiles/actions'
import { COMMUNITY_OPEN } from '@/lib/features'
import { getGroupsCached } from '@/lib/groups/queries'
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

/** Compteurs, puis bias et groupe favori. */
async function ProfileTop({ profile }: { profile: Profile }) {
  const t = await getT()
  const [{ user }, stats, { avg }] = await Promise.all([
    getViewer(),
    getProfileStats(profile.id),
    getUserRatings(profile.id),
  ])
  const bias = one(profile.bias)
  const favorite = one(profile.favorite)

  return (
    <>
      {stats && (
        <ProfileStats
          following={stats.followed}
          rated={stats.rated}
          avg={avg}
          likes={stats.liked}
        />
      )}
      {user?.id === profile.id && (
        <div className="flex gap-3">
          <ProfilePicker
            label={t('Bias')}
            current={bias ? { name: bias.stage_name, avatar: bias.photo_url } : null}
            source="members"
            onSelect={setBias}
          />
          <ProfilePicker
            label={t('Favorite')}
            current={favorite ? { name: favorite.name, avatar: favorite.image_url } : null}
            source="groups"
            onSelect={setFavoriteGroup}
          />
        </div>
      )}
    </>
  )
}

async function RecentRatings({ profile }: { profile: Profile }) {
  const t = await getT()
  const [{ user }, { recent }] = await Promise.all([getViewer(), getUserRatings(profile.id)])
  if (recent.length === 0) return null

  return (
    <Panel>
      <PanelHeader
        label={user?.id === profile.id ? t('Your recent ratings') : t('Recent ratings')}
      />
      <div className="divide-y">
        {recent.map((r, i) => {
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
  )
}

async function LikedMvs({ profile }: { profile: Profile }) {
  const t = await getT()
  const [{ user }, likedMvs, timeZone] = await Promise.all([
    getViewer(),
    getLikedMvs(profile.id, 30),
    getViewerTimeZone(),
  ])
  const ratings = await getRatingsForEvents(likedMvs.map((m) => m.id))
  const isOwner = user?.id === profile.id

  return (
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
  )
}

/** Visible du seul propriétaire : ses abonnements ne regardent que lui. */
async function FollowedGroups({ profile }: { profile: Profile }) {
  const t = await getT()
  const [{ user }, followedIds, timeZone] = await Promise.all([
    getViewer(),
    getFollowedGroupIds(),
    getViewerTimeZone(),
  ])
  if (user?.id !== profile.id || followedIds.size === 0) return null
  const groups = (await getGroupsCached()).filter((g) => followedIds.has(g.id))

  return (
    <section className="space-y-2">
      <h2 className="label-data">{t('Followed groups ({n})', { n: groups.length })}</h2>
      <div className="grid grid-cols-3 gap-[9px] sm:grid-cols-4">
        {groups.map((g) => (
          <GroupCard key={g.id} group={g} isFollowing timeZone={timeZone} />
        ))}
      </div>
    </section>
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

        {/* Chaque bloc arrive dès qu'il est prêt, sans attendre les autres. */}
        <Suspense fallback={<Skeleton className="h-36 w-full rounded-lg" />}>
          <ProfileTop profile={profile} />
        </Suspense>
        {COMMUNITY_OPEN && (
          <Suspense fallback={null}>
            <RecentRatings profile={profile} />
          </Suspense>
        )}
        <Suspense fallback={<Skeleton className="h-48 w-full rounded-lg" />}>
          <LikedMvs profile={profile} />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-48 w-full rounded-lg" />}>
          <FollowedGroups profile={profile} />
        </Suspense>

        {/* Bloc Settings supprimé (R4-G) : l'écrou du header de page mène à
            /account et le toggle thème vit dans le header du site (mobile
            inclus depuis R4-G). */}
      </div>
    </div>
  )
}
