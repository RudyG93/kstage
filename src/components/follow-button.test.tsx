// @vitest-environment jsdom
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/follows/actions', () => ({ toggleFollow: vi.fn() }))
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }))

import { toggleFollow, type FollowResult } from '@/lib/follows/actions'
import { toast } from 'sonner'
import { FollowButton } from './follow-button'

const toggleFollowMock = vi.mocked(toggleFollow)
const toastErrorMock = vi.mocked(toast.error)

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('FollowButton', () => {
  beforeEach(() => {
    toggleFollowMock.mockReset()
    toastErrorMock.mockReset()
    vi.mocked(toast).mockClear()
  })

  it('sans compte : suit quand même, et dit une fois où c’est gardé', async () => {
    toggleFollowMock.mockResolvedValueOnce({ guestTotal: 1 })
    const user = userEvent.setup()
    render(<FollowButton groupId="g1" name="aespa" initialFollowing={false} look="pill" />)

    await user.click(screen.getByRole('button', { name: 'Follow' }))
    expect(toggleFollowMock).toHaveBeenCalledWith('g1', false)
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith('Saved in this browser', expect.anything()),
    )

    toggleFollowMock.mockResolvedValueOnce({ guestTotal: 2 })
    await user.click(screen.getByRole('button', { name: 'Follow' }))
    await waitFor(() => expect(toggleFollowMock).toHaveBeenCalledTimes(2))
    expect(toast).toHaveBeenCalledTimes(1)
  })

  // 232 boutons « Suivre » sur la page Groupes, pour qui l'écoute.
  it.each(['card', 'hero', 'row'] as const)('un cœur seul (%s) dit qui l’on suit', (look) => {
    const button = (isFollowing: boolean) => (
      <FollowButton groupId="g1" name="aespa" initialFollowing={isFollowing} look={look} />
    )
    const { rerender } = render(button(false))
    expect(screen.getByRole('button', { name: 'Follow aespa', pressed: false })).toBeVisible()
    rerender(button(true))
    expect(screen.getByRole('button', { name: 'Follow aespa', pressed: true })).toBeVisible()
  })

  it('affiche la limite sans compte', async () => {
    toggleFollowMock.mockResolvedValueOnce({
      error: 'You can follow 60 groups without an account. Sign up to add more.',
    })
    const user = userEvent.setup()
    render(<FollowButton groupId="g1" name="aespa" initialFollowing={false} look="pill" />)
    await user.click(screen.getByRole('button', { name: 'Follow' }))
    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith(
        'You can follow 60 groups without an account. Sign up to add more.',
      ),
    )
  })

  it.each([
    {
      initialFollowing: false,
      initialLabel: 'Follow',
      optimisticLabel: 'Following',
      optimisticPressed: 'true',
    },
    {
      initialFollowing: true,
      initialLabel: 'Following',
      optimisticLabel: 'Follow',
      optimisticPressed: 'false',
    },
  ])(
    'toggles from $initialLabel with the current-state action argument',
    async ({ initialFollowing, initialLabel, optimisticLabel, optimisticPressed }) => {
      const request = deferred<FollowResult>()
      toggleFollowMock.mockReturnValueOnce(request.promise)
      const user = userEvent.setup()
      render(
        <FollowButton groupId="g1" name="aespa" initialFollowing={initialFollowing} look="pill" />,
      )

      const initialButton = screen.getByRole('button', { name: initialLabel })
      expect(initialButton).toHaveAttribute('aria-pressed', String(initialFollowing))
      expect(initialButton.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')

      await user.click(initialButton)

      const optimisticButton = screen.getByRole('button', { name: optimisticLabel })
      expect(optimisticButton).toHaveAttribute('aria-pressed', optimisticPressed)
      expect(optimisticButton).toBeDisabled()
      expect(toggleFollowMock).toHaveBeenCalledWith('g1', initialFollowing)

      await user.click(optimisticButton)
      expect(toggleFollowMock).toHaveBeenCalledTimes(1)

      await act(async () => {
        request.resolve({ guestTotal: null })
        await request.promise
      })
    },
  )

  it('keeps the newly confirmed state after server reconciliation', async () => {
    const request = deferred<FollowResult>()
    toggleFollowMock.mockReturnValueOnce(request.promise)
    const user = userEvent.setup()
    const { rerender } = render(
      <FollowButton groupId="g1" name="aespa" initialFollowing={false} look="pill" />,
    )

    await user.click(screen.getByRole('button', { name: 'Follow' }))
    rerender(<FollowButton groupId="g1" name="aespa" initialFollowing look="pill" />)

    await act(async () => {
      request.resolve({ guestTotal: null })
      await request.promise
    })

    await waitFor(() => {
      const button = screen.getByRole('button', { name: 'Following' })
      expect(button).toHaveAttribute('aria-pressed', 'true')
      expect(button).not.toBeDisabled()
    })
  })

  it('rolls back and reports a generic error when the mutation fails', async () => {
    const request = deferred<FollowResult>()
    toggleFollowMock.mockReturnValueOnce(request.promise)
    const user = userEvent.setup()
    render(<FollowButton groupId="g1" name="aespa" initialFollowing={false} look="pill" />)

    await user.click(screen.getByRole('button', { name: 'Follow' }))
    expect(screen.getByRole('button', { name: 'Following' })).toBeDisabled()

    await act(async () => {
      request.reject(new Error('database detail'))
      await request.promise.catch(() => undefined)
    })

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Follow' })).not.toBeDisabled()
      expect(toastErrorMock).toHaveBeenCalledWith(
        'That didn’t go through. Check your connection, then try again.',
      )
    })
  })
})
