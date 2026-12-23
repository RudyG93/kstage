// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import { AuthMenu } from './auth-menu'

// Régression §9.2 : l'avatar (ici les initiales) doit être rendu dans le trigger
// du menu compte quand l'user est connecté. Vérifie le câblage Base UI `render`.
describe('AuthMenu (logged in)', () => {
  it('renders the avatar initials in the account trigger', () => {
    render(<AuthMenu email="rudy@example.com" username="Remilio" avatarUrl={null} />)
    expect(screen.getByText('RE')).toBeInTheDocument()
  })

  // Régression 2026-12-23 : Base UI journalise une erreur console quand un item
  // rend un vrai <button> sans `nativeButton` (overlay rouge en dev).
  it('opens the menu without any console error', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<AuthMenu email="rudy@example.com" username="Remilio" avatarUrl={null} />)
    await userEvent.click(screen.getByRole('button', { name: 'Account menu' }))
    const signOutItem = await screen.findByRole('menuitem', { name: 'Sign out' })
    expect(signOutItem).toHaveAttribute('type', 'submit')
    expect(consoleError).not.toHaveBeenCalled()
    consoleError.mockRestore()
  })

  it('renders login/signup when logged out', () => {
    render(<AuthMenu email={null} />)
    expect(screen.getByText('Log in')).toBeInTheDocument()
  })
})
