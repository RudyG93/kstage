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

// Au retour, la liste repartait de ses 24 premières tuiles : le navigateur, qui cherchait
// l'ancienne hauteur, descendait jusqu'au bout des 500 groupes (2027-01-02).
test('revenir d’un groupe : la liste est où on l’avait laissée', async ({ page }) => {
  await page.goto('/groups')
  const card = page.locator('main a[href^="/groups/"]').nth(70)
  await expect(async () => {
    await page.mouse.wheel(0, 2500)
    await expect(card).toBeAttached({ timeout: 300 })
  }).toPass()
  await card.scrollIntoViewIfNeeded()
  const before = (await card.boundingBox())!.y
  const list = page.url()

  await card.click()
  await expect(page).not.toHaveURL(list)
  await page.goBack()
  await expect(page).toHaveURL(list)
  await expect.poll(async () => Math.round((await card.boundingBox())!.y - before)).toBe(0)
})

test('revenir d’un événement : le calendrier est au même mois', async ({ page }) => {
  await page.goto('/calendar')
  const pager = page.getByRole('group', { name: 'Month navigation' })
  const initial = await pager.textContent()
  await page.getByRole('button', { name: 'Previous month' }).click()
  await expect(pager).not.toHaveText(initial!)
  const previous = await pager.textContent()

  await page.locator('main .divide-y a[href^="/"]:visible').first().click()
  await expect(page).not.toHaveURL(/calendar/)
  await page.goBack()
  await expect(pager).toHaveText(previous!)
})
