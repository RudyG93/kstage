import { test, expect } from '@playwright/test'

// Header : la flèche retour et le menu des langues, communs à toutes les pages.

test.describe('Header', () => {
  test('retour vers la page précédente, ou vers la liste si on arrive de l’extérieur', async ({
    page,
  }) => {
    const back = page.getByRole('button', { name: 'Back', exact: true })

    await page.goto('/groups/aespa')
    await back.click()
    await expect(page).toHaveURL(/\/groups$/)
    // Un onglet principal n'a pas de flèche.
    await expect(back).toBeHidden()

    await page.goto('/concerts')
    await page.goto('/groups/aespa')
    await back.click()
    await expect(page).toHaveURL(/\/concerts$/)
  })

  test('changer de langue', async ({ page }) => {
    await page.goto('/shows')
    await page.getByRole('button', { name: 'Language', exact: true }).click()
    await page.getByRole('button', { name: 'Français', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
    await expect(page.getByRole('heading', { level: 1, name: 'Émissions musicales' })).toBeVisible()
  })
})
