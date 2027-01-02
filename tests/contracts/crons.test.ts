import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DIGEST_SEND_UTC } from '@/lib/notifications/prefs'

const { crons } = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
  crons: { path: string; schedule: string }[]
}
const hourOf = (path: string) =>
  Number(crons.find((c) => c.path === `/api/cron/${path}`)?.schedule.split(' ')[1])

// Vercel ne prévient pas : une route mal écrite répond 404 en silence, et une
// expression plus fréquente qu'une fois par jour bloque le déploiement (Hobby).
describe('vercel.json : tâches planifiées', () => {
  it.each(crons)('$path existe et ne tourne pas plus d’une fois par jour', (cron) => {
    expect(existsSync(`src/app${cron.path.split('?')[0]}/route.ts`)).toBe(true)
    expect(cron.schedule).toMatch(/^\d{1,2} \d{1,2} \* \* [\d*]$/)
  })

  it('envoie les notifications après la lecture de YouTube, à l’heure annoncée', () => {
    expect(hourOf('send-digest')).toBeGreaterThan(hourOf('scrape-youtube'))
    expect(hourOf('notify-comebacks')).toBeGreaterThan(hourOf('scrape-youtube'))
    expect(hourOf('send-digest')).toBe(DIGEST_SEND_UTC.hour)
  })
})
