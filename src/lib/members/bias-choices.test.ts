import { describe, expect, it } from 'vitest'
import { findByName } from '@/lib/search/by-name'
import { biasChoices } from './bias-choices'

type Row = Parameters<typeof biasChoices>[0][number]

const row = (id: string, stage_name: string, group: string, over: Partial<Row> = {}): Row => ({
  id,
  slug: id,
  stage_name,
  real_name: null,
  other_names: [],
  photo_url: null,
  status: 'active',
  canonical_id: null,
  groups: { name: group, is_solo: false },
  ...over,
})
const solo = { name: '', is_solo: true }

const ROWS = [
  // Jennie a sa page : sa fiche principale est chez elle.
  row('jennie', 'Jennie', '', { groups: { ...solo, name: 'Jennie' }, other_names: ['제니'] }),
  row('bp-jennie', 'Jennie', 'Blackpink', { canonical_id: 'jennie', photo_url: 'jennie.jpg' }),
  row('mark-127', 'Mark', 'NCT 127'),
  row('mark-dream', 'Mark', 'NCT DREAM', { canonical_id: 'mark-127' }),
  row('jackson', 'Jackson Wang', '', { groups: { ...solo, name: 'Jackson Wang' } }),
  row('got7-jackson', 'Jackson', 'GOT7', { canonical_id: 'jackson', status: 'former' }),
]
const choices = biasChoices(ROWS)
const found = (query: string) => findByName(choices, query, (choice) => choice).map((c) => c.id)

describe('biasChoices', () => {
  it('un choix par artiste, avec les groupes où il est encore', () => {
    expect(choices.map(({ name, subtitle }) => [name, subtitle])).toEqual([
      ['Jennie', 'Blackpink'],
      ['Mark', 'NCT 127, NCT DREAM'],
      ['Jackson Wang', undefined],
    ])
    expect(choices[0].avatar).toBe('jennie.jpg')
  })

  it('se trouve par son groupe, actuel ou ancien, et par son nom coréen', () => {
    expect(found('blackpink')).toEqual(['jennie'])
    expect(found('jennie blackpink')).toEqual(['jennie'])
    expect(found('got7')).toEqual(['jackson'])
    expect(found('제니')).toEqual(['jennie'])
    expect(found('nct dream')).toEqual(['mark-127'])
  })
})
