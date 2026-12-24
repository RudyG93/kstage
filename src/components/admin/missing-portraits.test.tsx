// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MissingPortraits } from './missing-portraits'

const actions = vi.hoisted(() => ({ getPortraitPicks: vi.fn(), uploadMemberPhoto: vi.fn() }))
vi.mock('@/lib/members/actions', () => actions)
// Le recadrage demande un vrai écran : ici, il rend l'image telle quelle.
vi.mock('./photo-cropper', () => ({
  PhotoCropper: ({ onSave }: { onSave: (photo: Blob) => Promise<unknown> }) => (
    <button type="button" onClick={() => onSave(new Blob(['x']))}>
      Enregistrer
    </button>
  ),
}))

const groups = [
  {
    id: 'g',
    name: 'KANDIS',
    followed: false,
    members: [
      { id: 'sia', name: 'Sia' },
      { id: 'heihei', name: 'Hei Hei' },
    ],
  },
]
const open = async () => {
  render(<MissingPortraits groups={groups} />)
  fireEvent.click(screen.getByRole('button', { name: /KANDIS/ }))
  await waitFor(() => expect(screen.getByText('Sia')).toBeTruthy())
}

describe('MissingPortraits', () => {
  beforeEach(() => {
    actions.getPortraitPicks.mockReset().mockResolvedValue({
      picks: { sia: [{ videoId: 'BCpZV4kt_EY', title: '#Sia #Kandis', frame: 1 }] },
    })
    actions.uploadMemberPhoto.mockReset().mockResolvedValue({ ok: true, photoUrl: '/sia.webp' })
  })

  it('ne cherche les images d’un groupe qu’une fois ouvert, et une seule fois', async () => {
    render(<MissingPortraits groups={groups} />)
    expect(actions.getPortraitPicks).not.toHaveBeenCalled()
    const row = screen.getByRole('button', { name: /KANDIS/ })
    fireEvent.click(row)
    await screen.findByRole('button', { name: 'Image 1 : #Sia #Kandis' })
    fireEvent.click(row)
    fireEvent.click(row)
    expect(actions.getPortraitPicks).toHaveBeenCalledTimes(1)
  })

  it('l’image choisie part avec sa vidéo, et l’artiste sort du compte', async () => {
    await open()
    fireEvent.click(await screen.findByRole('button', { name: 'Image 1 : #Sia #Kandis' }))
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await screen.findByText('En ligne')
    const [id, form] = actions.uploadMemberPhoto.mock.calls[0]
    expect(id).toBe('sia')
    expect(form.get('video')).toBe('BCpZV4kt_EY')
    expect(screen.getByText('1 sans portrait')).toBeTruthy()
  })

  it('une photo du téléphone part sans vidéo : elle n’a pas d’auteur à citer', async () => {
    await open()
    fireEvent.change(screen.getByLabelText('Envoyer une photo de Hei Hei'), {
      target: { files: [new File(['x'], 'photo.jpg', { type: 'image/jpeg' })] },
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(actions.uploadMemberPhoto).toHaveBeenCalled())
    const [id, form] = actions.uploadMemberPhoto.mock.calls[0]
    expect([id, form.get('video')]).toEqual(['heihei', null])
  })

  it('YouTube en panne : on le dit, et l’envoi reste possible', async () => {
    actions.getPortraitPicks.mockResolvedValue({ error: 'YouTube ne répond pas.' })
    await open()
    expect(await screen.findByText('YouTube ne répond pas.')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Ma photo' })).toHaveLength(2)
  })
})
