import { test, expect } from '@playwright/test'

// « Un avis ? » : le canal qui signale les fausses données, sur toutes les pages.
// SANS envoi : la CI tourne contre la base de production. L'envoi (longueur,
// limite par jour) est contrôlé dans la base (migrations 0038 et 0084).

test.describe('Feedback', () => {
  test('un sujet, un message, et l’envoi s’ouvre', async ({ page }) => {
    await page.goto('/shows')
    await page.getByRole('contentinfo').getByRole('button', { name: 'Feedback' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'Tell us' })).toBeVisible()
    // Rien à écrire tant qu'on n'a pas dit de quoi il s'agit.
    await expect(dialog.getByRole('textbox', { name: 'Your message' })).toBeHidden()

    await dialog.getByRole('radio', { name: /idea/i }).click()
    const send = dialog.getByRole('button', { name: 'Send' })
    await expect(send).toBeDisabled()
    await dialog.getByRole('textbox', { name: 'Your message' }).fill('short')
    await expect(send).toBeDisabled()
    await dialog.getByRole('textbox', { name: 'Your message' }).fill('A dark mode for the emails.')
    await expect(send).toBeEnabled()
    await expect(dialog.getByRole('checkbox', { name: /\/shows/ })).toBeChecked()

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  })

  test('sur une page de groupe, le sujet est déjà choisi', async ({ page }) => {
    await page.goto('/groups/aespa')
    await page.getByRole('button', { name: 'Something wrong on this page?' }).click()
    await expect(
      page.getByRole('radio', { name: /wrong or missing/i, checked: true }),
    ).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Your message' })).toBeVisible()
  })
})
