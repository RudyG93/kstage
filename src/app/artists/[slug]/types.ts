import type { getMemberBySlug } from '@/lib/members/queries'

export type Member = NonNullable<Awaited<ReturnType<typeof getMemberBySlug>>>
export type ArtistGroup = Member['groups']
