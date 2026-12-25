import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Un artiste discret (`lib/groups/prominence`) garde sa page, la recherche et ceux
// qui le suivent. Il ne doit revenir dans AUCUNE liste générale : une nouvelle
// requête d'événements dit donc soit de qui elle parle, soit `discreet`.

const LISTS = [
  'src/lib/events/queries.ts',
  'src/lib/events/concerts.ts',
  // Ceux qui passent à la télé ne sont jamais discrets.
  'src/lib/groups/promoting.ts',
]

/** Une requête, de `.from('events')` à la fin de sa fonction. */
const queriesOf = (file: string) =>
  readFileSync(file, 'utf8')
    .split(".from('events')")
    .slice(1)
    .map((rest) => rest.split(/\n\}\n/)[0])

/** Elle parle d'un artiste, d'un clip ou d'émissions précis, ou compte sans montrer. */
const IS_SCOPED = [
  /\.(?:eq|in)\('group_id'/,
  /\.eq\('groups\.slug'/,
  /\.eq\('type', 'music_show'\)/,
  /head: true/,
  /\.in\('id'/,
  // Une ligne par groupe, lue par la tuile de ce groupe.
  /select\('group_id, (?:type, )?(?:status, )?start_at/,
]

describe('les artistes discrets restent hors des listes générales', () => {
  it.each(LISTS)('%s', (file) => {
    const leaks = queriesOf(file).filter(
      (query) => !/discreet/.test(query) && !IS_SCOPED.some((scope) => scope.test(query)),
    )
    expect(leaks.map((query) => query.slice(0, 300))).toEqual([])
  })
})
