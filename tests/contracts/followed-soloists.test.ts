import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

/**
 * Suivre Stray Kids, c'est aussi suivre ce que Lee Know sort seul. Le 30 décembre 2026, ses
 * sorties ont changé de page, et de propriétaire en base : six écrans et trois envois qui
 * lisaient « les groupes suivis » ne les montraient plus. Un fichier qui croise le suivi et
 * des dates ou des clips passe donc par `follows/soloists`.
 */
const FOLLOWS = /getFollowedGroupIds|from\('user_follows'\)|readGuestFollows|loadReaders\(/
const DATES =
  /getUpcomingEvents\(|getUpcomingEventCountsByGroup\(|getUpcomingConcerts\(|getAllMvs\(|getCalendarMonthEvents\(|from\('events'\)/
/** `loadReaders` les ajoute aux abonnés des envois : vérifié plus bas. */
const WITH_SOLOISTS = /follows\/soloists|slugsOf|loadReaders\(/

const EXCEPT = [
  // Le suivi n'y remplit qu'un cœur.
  'app/artists/[slug]/solo-view.tsx',
  // Des comptes, pour l'administration.
  'lib/analytics/admin.ts',
]

it('une liste de « mes groupes » compte aussi leurs solistes', () => {
  const src = join(process.cwd(), 'src')
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file))
    .map((file) => ({ file, source: readFileSync(join(src, file), 'utf8') }))
    .filter(({ source }) => FOLLOWS.test(source) && DATES.test(source))
  expect(files.length).toBeGreaterThanOrEqual(8)
  const forgetful = files
    .filter(({ file, source }) => !WITH_SOLOISTS.test(source) && !EXCEPT.includes(file))
    .map(({ file }) => file)
  expect(forgetful).toEqual([])
  const readers = readFileSync(join(src, 'lib/notifications/load.ts'), 'utf8')
  expect(readers).toMatch(/follows: followsWithSoloists\(/)
})
