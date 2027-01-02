import { expect, it } from 'vitest'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { addSubUnits } from './new-sub-units'

const group = (id: string, over = {}) => ({
  id,
  slug: id.toLowerCase(),
  name: id,
  agency: 'SM Entertainment',
  is_solo: false,
  part_of: null,
  wiki_page: id,
  disbanded_on: null,
  on_hiatus: false,
  ...over,
})
const team = (group_id: string, ...pages: string[]) =>
  pages.map((wiki_page) => ({ group_id, slug: `${group_id}-${wiki_page}`, wiki_page }))
const page = (title: string, people: string[], over: { name?: string; discs?: string } = {}) => ({
  title,
  wikitext: `{{Infobox musical artist
| name = ${over.name ?? title}
| current =
| former = ${people.map((person) => `\n* [[${person}]]`).join('')}
}}
==Discography==
${over.discs ?? '===Mini albums===\n* [[Un disque]] (2016)'}`,
})

const run = async (pages: ReturnType<typeof page>[], tables: Record<string, never[]> | object) => {
  const db = tables as { groups: ReturnType<typeof group>[]; members: ReturnType<typeof team> }
  const before = db.groups.length
  const result = await addSubUnits(fakeDb(db as never), {
    read: async (category) => ({
      pages: category === 'Male subunits' ? pages : [],
      error: null,
    }),
    leads: async (titles) =>
      new Map(
        titles
          .filter((title) => title === 'Lizzy')
          .map((title) => [title, { title: 'Park Soo Ah', wikitext: '', categories: [] }]),
      ),
  })
  return { result, added: db.groups.slice(before) }
}

it('donne sa page à une sous-unité d’un de nos groupes, rattachée à lui', async () => {
  const { result, added } = await run([page('EXO-CBX', ['Xiumin', 'Baekhyun', 'Chen (EXO)'])], {
    groups: [group('EXO')],
    members: team('EXO', 'Xiumin', 'Baekhyun', 'Chen (EXO)', 'Kai'),
  })
  expect(result).toEqual({ read: 1, created: ['EXO-CBX (EXO)'], errors: [] })
  expect(added).toMatchObject([
    { slug: 'exo-cbx', name: 'EXO-CBX', wiki_page: 'EXO-CBX', part_of: 'EXO', discreet: true },
  ])
})

it('reconnaît une membre dont la page a changé de nom', async () => {
  const { added } = await run(
    [page('A.S. BLUE', ['Lizzy', 'Raina']), page('MAMAMOO+', ['Raina', 'Nana'])],
    {
      groups: [group('After School'), group('mamamoo')],
      members: team('After School', 'Park Soo Ah', 'Raina', 'Nana'),
    },
  )
  expect(added.map(({ slug }) => slug)).toEqual(['a-s-blue', 'mamamoo-plus'])
})

it('ni une collaboration, ni un trio sans disque, ni celle qu’on a déjà', async () => {
  const { added } = await run(
    [
      page('Triple H', ['Hyuna', 'Hui', 'Dawn']),
      page('PENTAGON Wooseok & Kino', ['Wooseok', 'Kino'], { discs: '' }),
      page('UAU', ['Hui', 'Kino']),
    ],
    {
      groups: [group('PENTAGON'), group('UAU')],
      members: team('PENTAGON', 'Hui', 'Dawn', 'Wooseok', 'Kino'),
    },
  )
  expect(added).toEqual([])
})

it('ODD EYE CIRCLE est à ARTMS, qui chante encore ; et chacune porte le nom qu’elle s’écrit', async () => {
  const people = ['Kim Lip', 'JinSoul', 'Choerry']
  const { added } = await run(
    [
      page('ODD EYE CIRCLE', people),
      page('Glow (sub-unit)', people, { name: 'Glow' }),
      page('Artms OGUOGU', people, { name: 'artms OGUOGU' }),
      page('ARTMS (Even of Day)', people),
    ],
    {
      groups: [group('LOONA', { on_hiatus: true }), group('ARTMS'), group('glow')],
      members: [
        ...team('LOONA', ...people, 'HeeJin', 'Chuu'),
        ...team('ARTMS', ...people, 'HeeJin'),
      ],
    },
  )
  expect(added.map(({ slug, name, part_of }) => [slug, name, part_of])).toEqual([
    ['odd-eye-circle', 'ODD EYE CIRCLE', 'ARTMS'],
    // « glow » est déjà l'adresse de quelqu'un.
    ['glow-artms', 'Glow', 'ARTMS'],
    ['artms-oguogu', 'artms OGUOGU', 'ARTMS'],
    ['artms-even-of-day', 'ARTMS (Even of Day)', 'ARTMS'],
  ])
})
