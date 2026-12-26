// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { byTour } from '@/lib/admin/tickets'
import { MissingTickets } from './missing-tickets'

const actions = vi.hoisted(() => ({ setTicketUrl: vi.fn(async () => ({ ok: true })) }))
vi.mock('@/lib/events/actions', () => actions)
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))

const row = (id: string, name: string, title: string) => ({
  id,
  title,
  start_at: '2027-02-25T15:00:00Z',
  groups: { name },
})

it('un lien collé vaut pour toutes les dates de la tournée, et pour elle seule', async () => {
  const tours = byTour([
    row('tokyo', 'NCT WISH', 'Tokyo — Into the Wish'),
    row('izna', 'izna', 'Fukuoka — Who Dat Girl?'),
    row('hyogo', 'NCT WISH', 'Hyogo — Into the Wish'),
  ])
  render(<MissingTickets tours={tours} />)
  expect(screen.getByText(/Tokyo, Hyogo/)).toBeTruthy()

  const input = screen.getByLabelText('Page des billets : NCT WISH — Into the Wish')
  fireEvent.change(input, { target: { value: 'https://nct-jp.net/live' } })
  fireEvent.submit(input.closest('form')!)
  await waitFor(() =>
    expect(actions.setTicketUrl).toHaveBeenCalledExactlyOnceWith(
      ['tokyo', 'hyogo'],
      'https://nct-jp.net/live',
    ),
  )
})
