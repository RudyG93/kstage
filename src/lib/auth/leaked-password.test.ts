import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isLeakedPassword } from './leaked-password'

const PASSWORD = 'Password1234'
const HASH = createHash('sha1').update(PASSWORD).digest('hex').toUpperCase()
const OTHER = '0018A45C4D1DEF81644B54AB7F969B88D65:1'

function mockApi(body: string, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('isLeakedPassword', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('reconnaît un mot de passe présent dans une fuite', async () => {
    mockApi([OTHER, `${HASH.slice(5)}:42`].join('\r\n'))
    expect(await isLeakedPassword(PASSWORD)).toBe(true)
  })

  it('accepte un mot de passe absent de la liste', async () => {
    mockApi(OTHER)
    expect(await isLeakedPassword(PASSWORD)).toBe(false)
  })

  it('ignore les lignes de remplissage (compteur à 0)', async () => {
    mockApi(`${HASH.slice(5)}:0`)
    expect(await isLeakedPassword(PASSWORD)).toBe(false)
  })

  it("n'envoie que les 5 premiers caractères de l'empreinte", async () => {
    const fetchMock = mockApi(OTHER)
    await isLeakedPassword(PASSWORD)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`https://api.pwnedpasswords.com/range/${HASH.slice(0, 5)}`)
    expect(JSON.stringify(init)).not.toContain(PASSWORD)
  })

  it('laisse passer si le service est en panne', async () => {
    mockApi('', 503)
    expect(await isLeakedPassword(PASSWORD)).toBe(false)

    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('timeout')))
    expect(await isLeakedPassword(PASSWORD)).toBe(false)
  })
})
