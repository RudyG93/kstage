// @vitest-environment jsdom
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Route } from 'next'

// vi.hoisted : les factories de vi.mock s'exécutent pendant la phase d'import,
// avant les const du corps du module (TDZ sinon).
const { followManyMock, pushMock } = vi.hoisted(() => ({
  followManyMock: vi.fn(),
  pushMock: vi.fn(),
}))
vi.mock('@/lib/follows/actions', () => ({
  followMany: (ids: string[]) => followManyMock(ids),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, refresh: vi.fn() }),
}))

import { OnboardingGrid } from './onboarding-grid'

// jsdom n'implémente pas matchMedia (utilisé par InstallPrompt au step
// notifications) — shim minimal non-matché.
window.matchMedia = vi.fn().mockImplementation((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(),
}))

const groups = Array.from({ length: 40 }, (_, i) => ({
  id: `id-${i}`,
  slug: `group-${i}`,
  name: `Group ${i}`,
  image: null,
}))

describe('OnboardingGrid', () => {
  beforeEach(() => {
    followManyMock.mockClear()
    pushMock.mockClear()
  })

  it('séquence complète : sélection → follow → notifications → done → /calendar', async () => {
    followManyMock.mockResolvedValue({ guestTotal: null })
    render(<OnboardingGrid groups={groups} />)

    // Objectif visible, compteur à 0.
    expect(screen.getByText(/Pick at least 3/)).toBeInTheDocument()
    expect(screen.getByText('0/3')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^Group 0$/ }))
    fireEvent.click(screen.getByRole('button', { name: /^Group 1$/ }))
    fireEvent.click(screen.getByRole('button', { name: /^Group 2$/ }))
    expect(screen.getByText('3/3')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Follow 3 & continue' }))

    // Étape notifications — en jsdom le push est `unsupported` (pas de
    // serviceWorker) → branche hint + « Continue » (jamais bloquant).
    await waitFor(() => expect(screen.getByText('Never miss a drop')).toBeInTheDocument())
    expect(followManyMock).toHaveBeenCalledWith(['id-0', 'id-1', 'id-2'])
    // RTL : un `name` string matche le nom accessible COMPLET (≠ Playwright).
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))

    // Étape done : CTA « voir son calendrier » → /calendar.
    await waitFor(() => expect(screen.getByText('Your calendar is ready')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /See your calendar/ }))
    expect(pushMock).toHaveBeenCalledWith('/calendar')
  })

  it('la recherche filtre TOUTE la liste (au-delà du top 30 affiché)', () => {
    render(<OnboardingGrid groups={groups} />)
    // Group 35 est hors du top 30 par défaut.
    expect(screen.queryByRole('button', { name: /^Group 35$/ })).not.toBeInTheDocument()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search groups' }), {
      target: { value: 'Group 35' },
    })
    expect(screen.getByRole('button', { name: /^Group 35$/ })).toBeInTheDocument()
  })

  it('groupes déjà suivis → ouvre directement l’étape notifications', () => {
    render(<OnboardingGrid groups={groups} followedCount={4} />)
    expect(screen.getByText('Never miss a drop')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByText(/4 groups followed/)).toBeInTheDocument()
  })

  it('une fois fini, propose de revenir à la page de départ', () => {
    render(<OnboardingGrid groups={groups} followedCount={1} next={'/groups/aespa' as Route} />)
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    fireEvent.click(screen.getByRole('button', { name: 'Back to where you were' }))
    expect(pushMock).toHaveBeenCalledWith('/groups/aespa')
  })

  it('sans compte : choix → son calendrier, sans étape notifications', async () => {
    followManyMock.mockResolvedValue({ guestTotal: 1 })
    render(<OnboardingGrid groups={groups} isGuest />)
    expect(screen.getByText(/No account needed/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Group 0$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'See my calendar' }))
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith('/'))
    expect(screen.queryByText('Never miss a drop')).not.toBeInTheDocument()
  })

  it('skip → sortie home sans follow', () => {
    render(<OnboardingGrid groups={groups} />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }))
    expect(followManyMock).not.toHaveBeenCalled()
  })
})

describe('l’étape des notifications, dessinée par le serveur', () => {
  const capabilities = ['PushManager', 'Notification'] as const

  /** Qui suivait des groupes avant d'avoir un compte arrive droit dessus (2027-01-02). */
  it('est la même dans le navigateur, qu’il sache ou non recevoir des notifications', async () => {
    const step = <OnboardingGrid groups={groups} followedCount={1} />
    for (const isCapable of [true, false]) {
      const container = document.createElement('div')
      container.innerHTML = renderToString(step)
      if (isCapable) {
        for (const name of capabilities) vi.stubGlobal(name, class {})
        vi.stubGlobal('navigator', { ...navigator, userAgent: 'Chrome', serviceWorker: {} })
      }
      const onRecoverableError = vi.fn()
      await act(async () => hydrateRoot(container, step, { onRecoverableError }))
      expect(onRecoverableError).not.toHaveBeenCalled()
      expect(container.textContent).toContain(isCapable ? 'Turn on notifications' : 'Continue')
      vi.unstubAllGlobals()
    }
  })
})
