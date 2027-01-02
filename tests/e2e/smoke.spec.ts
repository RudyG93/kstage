import { test, expect, type Page } from '@playwright/test'

// Smoke déconnecté : Landing + calendar accessible.

test.describe('Landing (logged out)', () => {
  test('hero + preuve live + mur visuel + double CTA', async ({ page }) => {
    await page.goto('/')

    // Hero : h1 + badge live + double CTA.
    await expect(
      page.getByRole('heading', { level: 1, name: /never miss a\s*comeback again/i }),
    ).toBeVisible()
    // .first() : le badge existe en double dans le DOM (variantes responsive /
    // duplication marquee) → strict mode violation sinon, surtout en prod où
    // l'hydratation est assez rapide pour monter le doublon avant l'assertion.
    await expect(page.getByText(/events from \d+ groups/i).first()).toBeVisible()
    // .first() : le CTA est rendu DEUX fois (2ᵉ écran + pied
    // de page longue) → strict mode violation sans .first().
    await expect(page.getByRole('link', { name: /pick your groups/i }).first()).toBeVisible()
    await expect(
      page.getByRole('link', { name: /browse the calendar first/i }).first(),
    ).toBeVisible()

    // 3 étapes : au moins la première (first() : le sous-titre du hero contient
    // aussi « Follow your groups »).
    await expect(page.getByText(/follow your groups/i).first()).toBeVisible()

    // Mur visuel : label « n groups & soloists » (groupes seedés en prod).
    // .first() : doublon DOM (variantes responsive), cf. badge live ci-dessus.
    await expect(page.getByText(/groups & soloists/i).first()).toBeVisible()
  })

  test('CTA principal navigue vers le choix des groupes, CTA secondaire vers /calendar', async ({
    page,
  }) => {
    await page.goto('/')
    await page
      .getByRole('link', { name: /pick your groups/i })
      .first()
      .click()
    await expect(page).toHaveURL(/\/onboarding$/)

    await page.goto('/')
    await page
      .getByRole('link', { name: /browse the calendar first/i })
      .first()
      .click()
    await expect(page).toHaveURL(/\/calendar$/)
  })
})

// Toutes les photos viennent de la vraie base, qui n'en offre que 5 Go par mois.
test('les essais ne téléchargent aucune image', async ({ page }) => {
  const images: string[] = []
  page.on('request', (request) => {
    if (request.resourceType() === 'image') images.push(request.url())
  })
  await page.goto('/groups')
  await expect(page.locator('main img').first()).toBeAttached()
  await page.waitForLoadState('networkidle')
  expect(images).toEqual([])
})

// Chaque onglet chargé d'avance est une page entière que le serveur calcule.
test('une première page n’en charge aucune autre d’avance', async ({ page }) => {
  const others: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    // Elle-même, une fois, quand le navigateur n'est pas à l'heure de Séoul.
    if (request.headers().rsc && pathname !== '/shows') others.push(pathname)
  })
  await page.goto('/shows')
  // Le chargement d'avance part une seconde et demie après l'affichage.
  await page.waitForTimeout(3000)
  expect(others).toEqual([])
})

// Sans compte de bout en bout : rien n'est écrit en base, tout tient dans un cookie.
test.describe('Sans compte', () => {
  test('choisir un groupe donne un accueil personnel', async ({ page }) => {
    await page.goto('/onboarding')
    await page.locator('main button[aria-pressed="false"]').first().click()
    await page.getByRole('button', { name: 'See my calendar' }).click()

    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('link', { name: 'Create account' })).toBeVisible()
    await expect(page.getByText('My groups')).toBeVisible()

    // Toujours là après un rechargement complet.
    await page.reload()
    await expect(page.getByRole('link', { name: 'Create account' })).toBeVisible()
  })
})

// iOS zoome sur tout champ de moins de 16 px, et la page reste zoomée ensuite.
test('mobile : aucun champ ne déclenche le zoom de l’iPhone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Règle réservée aux écrans tactiles.')
  for (const path of ['/search', '/groups', '/onboarding', '/signup']) {
    await page.goto(path)
    await expect(page.locator('main input:visible').first()).toBeVisible()
    const tooSmall = await page
      .locator('input:visible, select:visible, textarea:visible')
      .evaluateAll((fields) =>
        fields
          .filter((f) => parseFloat(getComputedStyle(f).fontSize) < 16)
          .map((f) => f.getAttribute('aria-label') ?? f.getAttribute('name')),
      )
    expect(tooSmall, path).toEqual([])
  }
})

test.describe('Calendar', () => {
  const MONTH_PAGER = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{4}\b/
  // Scopé au pager : les blocs de rail (« Rookies ») affichent eux aussi des
  // « MOIS AAAA », et un getByText global part en strict-mode violation.
  const monthPager = (page: Page) =>
    page.getByRole('group', { name: 'Month navigation' }).getByText(MONTH_PAGER)

  test('month grid renders + has next/prev navigation', async ({ page }) => {
    await page.goto('/calendar')
    // h1 « Calendar » (Data Desk) + pager de mois « ‹ Jul 2026 › ».
    await expect(page.getByRole('heading', { level: 1, name: 'Calendar' })).toBeVisible()
    await expect(monthPager(page)).toBeVisible()
    // Boutons (plus des liens) depuis la nav de mois 100 % client (2026-07-18).
    await expect(page.getByRole('button', { name: 'Next month' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Previous month' })).toBeVisible()
  })

  // Teste le câblage réel de la navigation (Next/Prev re-rendent le mois), pas
  // juste la présence des liens. Déterministe : on assert le changement du
  // pager (URL + texte) et le retour — PAS qu'un event précis s'affiche.
  test('next/previous month re-render the grid for the new month', async ({ page }) => {
    await page.goto('/calendar')
    const pager = monthPager(page)
    const initial = (await pager.textContent())?.trim() ?? ''
    expect(initial).not.toBe('')

    await page.getByRole('button', { name: 'Next month' }).click()
    // Nav client : l'URL est maintenue par history.replaceState (deep-link).
    await expect(page).toHaveURL(/[?&]month=\d{4}-\d{2}/)
    await expect(pager).not.toHaveText(initial) // le mois affiché a changé

    await page.getByRole('button', { name: 'Previous month' }).click()
    await expect(pager).toHaveText(initial) // retour au mois de départ
  })
})

test.describe('En français', () => {
  test.use({ locale: 'fr-FR' })

  test('la langue suit le navigateur, puis le choix du visiteur', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ne rate plus')

    await page.getByRole('button', { name: 'Langue: FR' }).click()
    await page.getByRole('button', { name: 'English', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Never miss')

    await page.goto('/calendar')
    await expect(page.getByRole('heading', { level: 1, name: 'Calendar' })).toBeVisible()
  })
})

for (const [lang, locale] of [
  ['ja', 'ja-JP'],
  ['ko', 'ko-KR'],
]) {
  test.describe(`En ${lang}`, () => {
    test.use({ locale })

    // Le 27/12/2026, le menu était écrasé et les titres collés : une police aux kana
    // étroits, et un `tracking-*` qui passait devant la règle japonaise. On lit donc
    // le style que le navigateur applique, pas celui qu'on a écrit.
    test('aucun caractère asiatique n’est écrasé ni resserré', async ({ page }) => {
      for (const path of ['/', '/calendar', '/groups', '/shows', '/concerts', '/mvs', '/about']) {
        await page.goto(path)
        await expect(page.locator('html')).toHaveAttribute('lang', lang)
        const squeezed = await page.evaluate(() =>
          [...document.querySelectorAll('body *')]
            .filter((el) =>
              [...el.childNodes].some(
                (node) =>
                  node.nodeType === 3 &&
                  /[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(node.textContent!),
              ),
            )
            .filter((el) => {
              const { fontFamily, letterSpacing } = getComputedStyle(el)
              return (
                parseFloat(letterSpacing) < 0 ||
                /Gothic UI|Meiryo UI|PGothic/i.test(fontFamily) ||
                !/sans-serif/.test(fontFamily)
              )
            })
            .map((el) => el.textContent),
        )
        expect(squeezed, path).toEqual([])
      }
    })
  })
}
