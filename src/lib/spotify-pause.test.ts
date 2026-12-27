import { expect, it } from 'vitest'
import { fakeDb } from '../../tests/helpers/fake-db'
import { spotifyPausedUntil } from './spotify'

// Le 27/12/2026, « Pages Spotify » a épuisé le quota : sans ceci, le robot Images aurait
// échoué le lendemain, avec un mail d'alerte.
it('le quota atteint par un robot fait patienter les autres', async () => {
  const until = (details: object, now: string) =>
    spotifyPausedUntil(
      fakeDb({
        scrape_log: [{ source: 'spotify_pages', ended_at: '2026-12-27T06:56:31Z', details }],
      }),
      new Date(now),
    )
  expect(await until({ quota: 86_373 }, '2026-12-28T04:30:00Z')).toEqual(
    new Date('2026-12-28T06:56:04Z'),
  )
  expect(await until({ quota: 86_373 }, '2026-12-28T08:30:00Z')).toBeNull()
  expect(await until({ quota: null }, '2026-12-27T08:30:00Z')).toBeNull()
  expect(await spotifyPausedUntil(fakeDb({}))).toBeNull()
})
