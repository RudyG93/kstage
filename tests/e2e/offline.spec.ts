import { test, expect } from '@playwright/test'

// Dans le métro, l'appli installée s'ouvrait sur la page d'erreur du navigateur (2027-01-02).
test('l’appli installée s’ouvre sans réseau', async ({ page, context }) => {
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window)
    window.matchMedia = (query) =>
      query === '(display-mode: standalone)'
        ? Object.defineProperty(real(query), 'matches', { value: true })
        : real(query)
  })
  await page.goto('/')
  const isSaved = () => page.evaluate(async () => Boolean(await caches.match('/saved.json')))
  await expect.poll(isSaved, { timeout: 30_000 }).toBe(true)

  await context.setOffline(true)
  await page.goto('/')
  await expect(page.getByRole('status').getByText(/this is the page from/)).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Never miss')
  await page.goto('/calendar')
  await expect(page.getByRole('heading', { level: 1, name: 'Calendar' })).toBeVisible()

  // Une page jamais gardée le dit, et s'ouvre d'elle-même quand le réseau revient.
  await page.goto('/groups/aespa')
  await expect(page.getByRole('heading', { name: 'No connection' })).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByRole('heading', { level: 1, name: 'aespa' })).toBeVisible()
})
