// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, expect, it, vi } from 'vitest'
import type { GroupSummary } from '@/lib/groups/queries'
import { translatorFor } from '@/lib/i18n/dictionaries'
import { loadFans } from '@/lib/sources/popularity'
import type { Database } from '@/types/database'
import { fakeDb } from '../../../tests/helpers/fake-db'
import { Landing } from './landing'

vi.mock('#i18n', () => ({ useT: () => translatorFor('fr') }))
afterEach(cleanup)

const group = (slug: string, name: string, artist_slug: string | null = null) =>
  ({ id: slug, slug, name, artist_slug, image_url: `${slug}.webp` }) as GroupSummary

it('les plus suivis d’abord : BLACKPINK en tête, même quand Rosé partage sa chaîne', async () => {
  const source = (id: string, group_id: string, url: string, subscriber_count: number) => ({
    id,
    type: 'youtube_api',
    group_id,
    url,
    channel_id: null,
    subscriber_count,
  })
  const tables = {
    sources: [
      source('1', 'rose', '@rose', 20_500_000),
      source('2', 'rose', '@BLACKPINK', 102_000_000),
      source('3', 'blackpink', '@BLACKPINK', 102_000_000),
      source('4', 'katseye', '@katseye', 11_000_000),
    ],
    members: [
      { id: 'rose', group_id: 'rose', canonical_id: null },
      { id: 'bp-rose', group_id: 'blackpink', canonical_id: 'rose' },
      { id: 'bp-jennie', group_id: 'blackpink', canonical_id: null },
      { id: 'lara', group_id: 'katseye', canonical_id: null },
    ],
  }
  const fans = await loadFans(fakeDb(tables) as unknown as SupabaseClient<Database>)
  render(
    <Landing
      groups={[
        group('katseye', 'KATSEYE'),
        group('blackpink', 'BLACKPINK'),
        group('rose', 'Rosé', 'rose'),
      ]}
      previewEvents={[]}
      recentMvs={[]}
      eventsCount={0}
      subscriberCounts={fans}
      timeZone="UTC"
    />,
  )
  const wall = ['BLACKPINK', 'Rosé', 'KATSEYE']
  const shown = screen.getAllByRole('link').map((link) => link.getAttribute('aria-label') ?? '')
  expect(shown.filter((label) => wall.includes(label))).toEqual(wall)
})

it('une sous-unité n’est pas un artiste de plus', () => {
  render(
    <Landing
      groups={[
        group('exo', 'EXO'),
        group('baekhyun', 'Baekhyun', 'baekhyun'),
        { ...group('exo-cbx', 'EXO-CBX'), part_of: 'exo' },
      ]}
      previewEvents={[]}
      recentMvs={[]}
      eventsCount={0}
      timeZone="UTC"
    />,
  )
  expect(screen.getByText('2 groupes et solistes')).toBeTruthy()
  expect(screen.queryByText('EXO-CBX')).toBeNull()
})
