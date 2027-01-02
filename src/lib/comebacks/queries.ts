import { cache } from 'react'
import type { DiscKind } from '@/lib/discs/merge'
import { getDiscsBetween } from '@/lib/discs/queries'
import { listenLinksOf } from '@/lib/events/comeback-months'
import { kstDayKey } from '@/lib/events/date'
import { isSungBy } from '@/lib/events/listen'
import { STAGE_SELECT, type MvEvent } from '@/lib/events/queries'
import { stagesIn } from '@/lib/events/stage-video'
import { createPublicClient } from '@/lib/supabase/public'
import { visitorCountry } from '@/lib/visitor-country'
import {
  buildStory,
  DAYS_BEFORE,
  isClipOf,
  NAMED_DAYS,
  SONG_DAYS,
  type Group,
  type ReleaseNotes,
} from './story'

const RELEASE_SELECT =
  'id, group_id, slug, title, singers, type, start_at, status, source_url, teaser_url, apple_music_id, apple_music_world_id, groups!inner(slug, artist_slug, name, color_hex, image_url, image_landscape, banner_url, debut_date, confidence)'

const around = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * 86_400_000).toISOString()

/** Une sortie par son adresse. Les métadonnées et la page la demandent toutes les deux. */
export const getRelease = cache(async (slug: string) => {
  const { data, error } = await createPublicClient()
    .from('events')
    .select(RELEASE_SELECT)
    .eq('slug', slug)
    .eq('type', 'release')
    .eq('hidden', false)
    .maybeSingle()
  if (error) throw error
  return data
})
export type Release = NonNullable<Awaited<ReturnType<typeof getRelease>>>

async function getNotes(eventIds: readonly string[]): Promise<Map<string, ReleaseNotes>> {
  const { data, error } = await createPublicClient()
    .from('release_pages')
    .select('event_id, wiki_page, kind, title_tracks, tracks, videos')
    .in('event_id', eventIds)
  if (error) throw error
  // `tracks` et `videos` : du JSON écrit par notre seul robot, dans cette forme.
  return new Map(data.map((row) => [row.event_id, row as unknown as ReleaseNotes]))
}

/** Single, EP ou album : ce que dit la page de chaque sortie, entre deux jours à Séoul. */
export async function getKindsBetween(from: string, to: string): Promise<Map<string, DiscKind>> {
  const { data, error } = await createPublicClient()
    .from('release_pages')
    .select('event_id, kind, events!inner(start_at)')
    .gte('events.start_at', `${from}T00:00:00+09:00`)
    .lte('events.start_at', `${to}T23:59:59+09:00`)
    .limit(1000)
  if (error) throw error
  return new Map(data.map(({ event_id, kind }) => [event_id, kind as DiscKind]))
}

/** Tout ce qui entoure une sortie. */
export const getStory = cache(async (release: Release) => {
  const supabase = createPublicClient()
  const { group_id, start_at } = release
  const day = kstDayKey(start_at)
  const dayKey = (days: number) => around(`${day}T00:00:00Z`, days).slice(0, 10)
  const [notes, clips, stages, wins, siblings, partners, members, discs, country] =
    await Promise.all([
      getNotes([release.id]),
      supabase
        .from('events')
        .select(
          'id, slug, title, singers, type, start_at, source_url, image_url, mv_kind, groups!inner(slug, artist_slug, name, color_hex, image_url)',
        )
        .eq('group_id', group_id)
        .eq('type', 'mv')
        .in('mv_kind', ['main', 'member'])
        .eq('hidden', false)
        .gte('start_at', around(start_at, -SONG_DAYS))
        .lte('start_at', around(start_at, SONG_DAYS))
        .order('start_at', { ascending: false }),
      supabase
        .from('events')
        .select(`${STAGE_SELECT}, stage_title`)
        .eq('group_id', group_id)
        .eq('type', 'music_show')
        .eq('hidden', false)
        .or('lineup_state.is.null,lineup_state.neq.unconfirmed')
        .gte('start_at', around(start_at, -DAYS_BEFORE))
        .lte('start_at', around(start_at, NAMED_DAYS))
        .order('start_at', { ascending: true }),
      supabase
        .from('show_episodes')
        .select('show_title, kst_day, episode_number, winner_song, winner_nth')
        .eq('winner_group_id', group_id)
        .gte('kst_day', dayKey(-DAYS_BEFORE))
        .lte('kst_day', dayKey(NAMED_DAYS))
        .order('kst_day', { ascending: true }),
      supabase
        .from('events')
        .select('id, slug, title, start_at, release_pages(title_tracks, tracks)')
        .eq('group_id', group_id)
        .eq('type', 'release')
        .eq('hidden', false)
        .not('slug', 'is', null)
        .order('start_at', { ascending: true }),
      // « Lowkey » est de PLAVE et de RIIZE : la même page à la source, rangée chez chacun.
      supabase
        .from('events')
        .select('id, title, groups!inner(slug, artist_slug, name)')
        .eq('type', 'release')
        .eq('source_url', release.source_url ?? '')
        .eq('hidden', false)
        .neq('group_id', group_id)
        .order('id'),
      supabase
        .from('members')
        .select('slug, stage_name, other_names, photo_url')
        .eq('group_id', group_id)
        .eq('status', 'active'),
      getDiscsBetween(dayKey(-3), dayKey(3), group_id),
      visitorCountry(),
    ])
  for (const { error } of [clips, stages, wins, siblings, partners, members]) if (error) throw error

  const others = siblings.data ?? []
  const at = others.findIndex(({ id }) => id === release.id)
  const next = at === -1 ? undefined : others[at + 1]
  const own = notes.get(release.id) ?? null
  return {
    ...buildStory({
      release,
      group: release.groups,
      notes: own,
      clips: (clips.data ?? []) as MvEvent[],
      stages: stagesIn(stages.data ?? [], country),
      wins: wins.data ?? [],
      neighbours: others
        .filter(
          (other) =>
            other.id !== release.id &&
            other.start_at > around(start_at, -NAMED_DAYS) &&
            other.start_at < around(start_at, NAMED_DAYS),
        )
        .map((other) => ({
          release: other,
          notes: other.release_pages as unknown as Pick<
            ReleaseNotes,
            'title_tracks' | 'tracks'
          > | null,
        })),
    }),
    notes: own,
    partners: partners.data ?? [],
    // « Dang » est chez Stray Kids, mais c'est Hyunjin qu'on veut voir.
    soloists: (members.data ?? []).filter(({ stage_name, other_names }) =>
      isSungBy([stage_name, ...(other_names ?? [])], release.title, release.groups),
    ),
    listen: listenLinksOf(release, discs, country),
    previous: others[at - 1] ?? null,
    next: next ?? null,
  }
})
export type ComebackStory = Awaited<ReturnType<typeof getStory>>

/** La sortie dont ce clip fait partie : la plus proche, l'album plutôt que son extrait. */
export async function getReleaseOfClip(
  clip: Pick<MvEvent, 'title' | 'start_at' | 'source_url' | 'mv_kind'> & { group_id: string },
  group: Group,
) {
  const { data, error } = await createPublicClient()
    .from('events')
    .select('id, slug, title, start_at, status, teaser_url')
    .eq('group_id', clip.group_id)
    .eq('type', 'release')
    .eq('hidden', false)
    .not('slug', 'is', null)
    .gte('start_at', around(clip.start_at, -SONG_DAYS))
    .lte('start_at', around(clip.start_at, SONG_DAYS))
  if (error) throw error
  if (data.length === 0) return null
  const notes = await getNotes(data.map(({ id }) => id))
  const size = (id: string) => notes.get(id)?.tracks.length ?? 0
  return (
    data
      .filter((release) => isClipOf(clip, release, group, notes.get(release.id) ?? null))
      .toSorted((a, b) => size(b.id) - size(a.id))[0] ?? null
  )
}
