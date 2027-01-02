import { getViewer } from '@/lib/supabase/viewer'
import { getNonSoloGroupsCached, getSoloArtistsCached } from '@/lib/groups/queries'
import { withHomeReleases } from '@/lib/groups/activity'
import { byFame, toPickFrom } from '@/lib/groups/order'
import { getLastReleaseByGroupCached } from '@/lib/events/queries'
import { getYoutubeFans } from '@/lib/sources/queries'
import { recallNext } from '@/lib/auth/next-cookie'
import { getFollowedGroupIds } from '@/lib/follows/queries'
import { getSoloists } from '@/lib/follows/soloists'
import { OnboardingGrid } from '@/components/onboarding/onboarding-grid'
import { UsernameStep } from '@/components/onboarding/username-step'
import { TrackView } from '@/components/analytics/track-view'
import { getT } from '@/lib/i18n/server'

export async function generateMetadata() {
  const t = await getT()
  return { title: t('Pick your groups') }
}

// Le choix des groupes, qui remplit le calendrier. Deux publics :
// - un visiteur sans compte (bouton de la landing) : grille, puis son calendrier ;
// - un compte tout neuf (après le code par mail, ou /auth/callback) : pseudo si
//   besoin, grille si aucun groupe, puis les notifications.
export default async function OnboardingPage() {
  const { user, profile } = await getViewer()

  // Compte créé via Google/Discord/X : le pseudo n'a pas encore été choisi.
  // Une fois enregistré, l'action revalide la page et la grille prend le relais.
  if (user && !profile?.username) {
    return (
      <div className="mx-auto w-full max-w-sm px-4 py-10">
        <UsernameStep />
      </div>
    )
  }

  // Des groupes déjà suivis → la grille est inutile, on ouvre directement
  // l'étape suivante. ⚠️ Ne PAS rediriger ici : enregistrer les choix recharge
  // cette page, et une redirection vers l'accueil sautait l'étape « activer les
  // notifications » pour tout le monde (0 abonné, constaté le 2026-12-23).
  const [followed, next] = await Promise.all([getFollowedGroupIds(), recallNext()])

  const [groups, soloArtists, soloists, fans, lastReleases] = await Promise.all([
    getNonSoloGroupsCached(),
    getSoloArtistsCached(),
    getSoloists(),
    getYoutubeFans(),
    getLastReleaseByGroupCached(),
  ])
  // Tout le monde part : la grille montre les trente premiers, la recherche fouille le reste.
  const compare = byFame(fans, withHomeReleases(lastReleases, soloists))
  const all = toPickFrom([...groups, ...soloArtists], compare, soloists).map(
    ({ id, slug, name, image_url }) => ({ id, slug, name, image: image_url }),
  )

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <TrackView event="onboarding_started" />
      <OnboardingGrid groups={all} followedCount={followed.size} next={next} isGuest={!user} />
    </div>
  )
}
