// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { matchesGroup } from '@/lib/scrapers/group-match'

vi.mock('@/lib/follows/actions', () => ({ toggleFollow: vi.fn() }))
const { FollowButton } = await import('@/components/follow-button')

/**
 * « Moon », « Sun », « Neptune » : les sous-unités de tripleS portent des mots de
 * tous les jours. Un robot qui les cherche par leur nom leur donnerait les disques
 * de Moon Byul. `groups.part_of` dit que tout paraît sous le nom du groupe principal.
 */

// Lectures d'UN groupe, ou de ceux dont on connaît déjà le numéro : pas une recherche par nom.
const BY_ID = /\.(?:eq|in|like|ilike)\('(?:id|slug)'/
// Ceux-là doivent connaître les sous-unités : pour ne pas les ajouter deux fois, lire
// leur propre fiche, soigner leur image, ou ne pas prendre leur adresse.
const KNOWS_THEM = new Set([
  'src/lib/scrapers/debuts/ingest.ts',
  'src/lib/scrapers/debuts/roster-watch.ts',
  'src/lib/scrapers/kpop-wiki/group-status.ts',
  'src/lib/scrapers/soloists.ts',
])

describe('les robots ne cherchent rien au nom d’une sous-unité', () => {
  const queries = ['src/lib/scrapers', 'src/app/api/cron'].flatMap((root) =>
    readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts') && !file.includes('.test.'))
      .map((file) => join(root, file).replaceAll('\\', '/'))
      .filter((file) => !KNOWS_THEM.has(file))
      .flatMap((file) =>
        readFileSync(file, 'utf8')
          .split(".from('groups')")
          .slice(1)
          .map((query) => ({ file, query: query.split(/\n\s*\n|\n {2}(?:const|if|for) /)[0] })),
      )
      .filter(({ query }) => /^\s*\.select\(/.test(query) && !BY_ID.test(query)),
  )

  it('lit bien les listes d’artistes des robots', () => {
    expect(queries.length).toBeGreaterThanOrEqual(7)
  })

  it.each(queries)('$file', ({ query }) => {
    expect(query).toContain(".is('part_of', null)")
  })
})

describe('sa page montre ses clips', () => {
  const clips = [
    ['Acid Angel from Asia', ['AAA'], '트리플에스(tripleS AAA) ‘Generation’ MV'],
    ['+(KR)ystal Eyes', [], 'tripleS(트리플에스) +(KR)ystal Eyes ‘Touch+’ MV'],
    ['∞!', [], 'tripleS(トリプルエス) ∞! ‘Password’ Official MV'],
    ['Sun', [], "tripleS(트리플에스) msnz sun 'Bubble Gum Girl' Official MV"],
  ] as const

  it.each(clips)('%s', (name, aliases, title) => {
    expect(matchesGroup(title, name, aliases)).toBe(true)
    const others = clips.filter(([other]) => other !== name)
    expect(others.filter(([, , its]) => matchesGroup(its, name, aliases))).toEqual([])
  })
})

it('la suivre, c’est suivre son groupe, et le bouton le dit', () => {
  render(
    <FollowButton groupId="triples" name="tripleS" initialFollowing={false} look="pill" showName />,
  )
  expect(screen.getByRole('button').textContent).toBe('Follow tripleS')
})
