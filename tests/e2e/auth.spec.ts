import { test, expect } from '@playwright/test'

// Golden path : login → follow → filtres sidebar → mes events → logout.
// Utilise un compte test fixe (confirmé côté Supabase) fourni via env.
// Skip proprement si non configuré, pour ne pas casser la CI.
const email = process.env.E2E_AUTH_EMAIL ?? ''
const password = process.env.E2E_AUTH_PASSWORD ?? ''

test.describe('auth golden path', () => {
  test.skip(
    !email || !password,
    'Set E2E_AUTH_EMAIL / E2E_AUTH_PASSWORD (a confirmed Supabase user) to run.',
  )

  // Chromium uniquement : le golden path MUTE l'état du compte test partagé
  // (follows) et le signOut Supabase est global (révoque toutes les sessions).
  // Deux projets en parallèle sur le même compte = interférences flaky en CI.
  // L'UI auth est indépendante du viewport ; mobile garde smoke/search/feedback.
  test.skip(({ isMobile }) => Boolean(isMobile), 'Golden path sur chromium seul (compte partagé).')

  test('sign in, follow, multi-filter, connected home, sign out', async ({ page }) => {
    // Le vrai Supabase : le 2026-12-27, il a mis 9,8 s à ouvrir la session (0,5 s d'habitude).
    test.setTimeout(60_000)
    // Sign in → redirigé vers l'accueil connecté `/` (l'ancienne route `/my`
    // a été retirée ; ce test l'attendait encore mais ne tournait jamais).
    await page.goto('/login')
    await page.getByLabel('Email or username').fill(email)
    // `exact` : sinon "Password" matche aussi le bouton "Show password".
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/$/, { timeout: 20_000 })

    // Suivre un groupe. Le bouton de suivi des cards est un cœur icon-only :
    // son nom accessible est "Follow" / "Unfollow" (aria-label), pas du texte.
    // ⚠️ exact:true OBLIGATOIRE : getByRole matche par sous-chaîne par défaut,
    // donc { name: 'Follow' } matche AUSSI « Unfollow » — le test cliquait le
    // 1er bouton Unfollow et désabonnait un groupe du compte test à chaque run
    // (données réelles détruites, découvert le 2026-07-05).
    await page.goto('/groups')
    const firstFollow = page.getByRole('button', { name: 'Follow', exact: true }).first()
    if (await firstFollow.count()) await firstFollow.click()
    await expect(page.getByRole('button', { name: 'Unfollow', exact: true }).first()).toBeVisible()

    // Les filtres de type : la bascule se fait dans le navigateur, sans redemander la page.
    // L'adresse les retient, pour les retrouver en revenant d'un événement.
    await page.goto('/calendar')
    const asked: string[] = []
    page.on('request', (request) => {
      const url = new URL(request.url())
      const isPrefetch = request.headers()['next-router-prefetch'] !== undefined
      if (url.pathname === '/calendar' && !isPrefetch) asked.push(url.href)
    })

    const mvChip = page.getByRole('button', { name: 'MV', exact: true })
    await mvChip.scrollIntoViewIfNeeded()
    await mvChip.click()
    await expect(mvChip).toHaveAttribute('aria-pressed', 'true')
    await expect(page).toHaveURL(/[?&]type=mv$/)

    // 2e filtre : "Release" s'ajoute (multi-toggle).
    const releaseChip = page.getByRole('button', { name: 'Release', exact: true })
    await releaseChip.click()
    await expect(releaseChip).toHaveAttribute('aria-pressed', 'true')
    await expect(mvChip).toHaveAttribute('aria-pressed', 'true')

    // Re-click MV → seul Release reste actif.
    await mvChip.click()
    await expect(mvChip).toHaveAttribute('aria-pressed', 'false')
    await expect(releaseChip).toHaveAttribute('aria-pressed', 'true')
    expect(asked).toEqual([])

    // La home connectée affiche la sidebar "My groups" (preuve d'état connecté
    // + au moins un groupe suivi → l'empty-state a disparu).
    await page.goto('/')
    await expect(page.getByText('My groups')).toBeVisible()
    await expect(page.getByText("You don't follow any groups yet.")).toHaveCount(0)

    // Sign out → ouvrir le menu compte (avatar) puis Sign out → retour à l'accueil.
    await page.getByRole('button', { name: 'Account menu' }).click()
    await page.getByRole('menuitem', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/$/)
  })
})
