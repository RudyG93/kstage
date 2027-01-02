import { globSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { deleteAccount } from './actions'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`redirection : ${to}`)
  },
}))

const removed = vi.fn(async () => ({ error: null }))
const deleteUser = vi.fn(async () => ({ error: null as { message: string } | null }))
const signOut = vi.fn(async () => ({ error: null }))

/** Un visiteur connecté, avec deux photos rangées à son nom. */
function signedIn(email: string, username: string | null) {
  const query = {
    select: () => query,
    eq: () => query,
    maybeSingle: async () => ({ data: username && { username } }),
  }
  const auth = { getUser: async () => ({ data: { user: { id: 'u1', email } } }), signOut }
  vi.mocked(createClient).mockResolvedValue({ auth, from: () => query } as never)
  const list = async () => ({ data: [{ name: 'a.webp' }, { name: 'b.webp' }] })
  vi.mocked(createServiceClient).mockReturnValue({
    storage: { from: () => ({ list, remove: removed }) },
    auth: { admin: { deleteUser } },
  } as never)
}
const typing = (name: string) => {
  const form = new FormData()
  form.set('name', name)
  return deleteAccount(null, form)
}

describe('supprimer son compte', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('ADMIN_EMAILS', 'rudy@kstage.test')
  })

  it('demande le bon nom, à la casse près', async () => {
    signedIn('lou@kstage.test', 'Lou_Paris')
    expect(await typing('lou')).toEqual({ error: 'That doesn’t match. Check the spelling.' })
    expect(await typing('')).toEqual({ error: 'That doesn’t match. Check the spelling.' })
    expect(deleteUser).not.toHaveBeenCalled()

    await expect(typing(' lou_paris ')).rejects.toThrow('redirection : /login?deleted=1')
    expect(removed).toHaveBeenCalledWith(['u1/a.webp', 'u1/b.webp'])
    expect(deleteUser).toHaveBeenCalledWith('u1')
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('sans pseudo, c’est l’adresse e-mail', async () => {
    signedIn('lou@kstage.test', null)
    await expect(typing('lou@kstage.test')).rejects.toThrow('/login?deleted=1')
  })

  it('reste connecté si la suppression a échoué', async () => {
    signedIn('lou@kstage.test', 'Lou')
    deleteUser.mockResolvedValueOnce({ error: { message: 'panne' } })
    expect(await typing('Lou')).toMatchObject({ error: expect.stringContaining('Could not') })
    expect(signOut).not.toHaveBeenCalled()
  })

  it('refuse le compte de l’administration', async () => {
    signedIn('Rudy@kstage.test', 'rudy')
    expect(await typing('rudy')).toMatchObject({ error: expect.stringContaining('Could not') })
    expect(removed).not.toHaveBeenCalled()
  })

  // Une seule ligne oubliée, et la base refuserait de supprimer le compte.
  it('la base efface ou délie tout ce qui cite un compte', () => {
    const forgotten = globSync('supabase/migrations/*.sql').flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .filter((line) => /references\s+(?:auth\.users|(?:public\.)?profiles)\b/i.test(line))
        .filter((line) => !/on delete (?:cascade|set null)/i.test(line))
        .map((line) => `${basename(file)} ${line.trim()}`),
    )
    // `event_suggestions` a été supprimée depuis (0102).
    expect(forgotten).toEqual(['0001_init.sql reviewed_by uuid references auth.users(id),'])
  })
})
