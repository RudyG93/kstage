import { test, expect } from '@playwright/test'

// Header : la flèche retour, commune à toutes les pages.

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
})
