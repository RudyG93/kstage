// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Toaster } from 'sonner'
import { describe, expect, it, vi } from 'vitest'
import { ReviewList } from './review-list'

const rows = [
  { id: 'a', name: 'A2O SOUL', facts: 'M Countdown' },
  { id: 'b', name: 'N.TOP', facts: 'Inkigayo' },
  { id: 'c', name: 'Lacuna', facts: 'Show Champion' },
]
const button = (name: string, index = 0) => screen.getAllByRole('button', { name })[index]

describe('ReviewList', () => {
  // En premier : sonner garde les annonces des essais précédents.
  it('un artiste écarté revient avec « Annuler »', async () => {
    const onRestore = vi.fn().mockResolvedValue({})
    const onDismiss = vi.fn().mockResolvedValue({})
    render(
      <>
        <Toaster />
        <ReviewList rows={rows} onAdd={vi.fn()} onDismiss={onDismiss} onRestore={onRestore} />
      </>,
    )
    fireEvent.click(button('Écarter'))
    fireEvent.click(await screen.findByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.getByText('A2O SOUL')).toBeTruthy())
    expect(onRestore).toHaveBeenCalledWith('a')
  })

  it('écarter retire la ligne', async () => {
    const onDismiss = vi.fn().mockResolvedValue({})
    render(<ReviewList rows={rows} onAdd={vi.fn()} onDismiss={onDismiss} onRestore={vi.fn()} />)
    fireEvent.click(button('Écarter'))
    await waitFor(() => expect(screen.queryByText('A2O SOUL')).toBeNull())
    expect(onDismiss).toHaveBeenCalledWith('a')
    expect(screen.getByText('N.TOP')).toBeTruthy()
  })

  it('un ajout en échec garde sa ligne, les autres suivent', async () => {
    const onAdd = vi
      .fn()
      .mockResolvedValueOnce({ error: 'pas de fiche' })
      .mockRejectedValueOnce(new Error('coupure'))
      .mockResolvedValueOnce({ note: 'déjà là' })
    render(<ReviewList rows={rows} onAdd={onAdd} onDismiss={vi.fn()} onRestore={vi.fn()} />)
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
    expect(screen.getByText('3 sélectionnés')).toBeTruthy()
    fireEvent.click(button('Ajouter', 3))
    await waitFor(() => expect(screen.queryByText('Lacuna')).toBeNull())
    expect(onAdd.mock.calls.flat()).toEqual(['a', 'b', 'c'])
    expect(screen.getByText('A2O SOUL')).toBeTruthy()
    expect(screen.getByText('N.TOP')).toBeTruthy()
  })
})
