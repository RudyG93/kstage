import { notFound, redirect } from 'next/navigation'
import { PageRails } from '@/components/layout/page-rails'
import { DebutClassBlock, SpotlightBlock } from '@/components/rails/discovery-blocks'
import { RailStack } from '@/components/rails/rail-stack'
import { Breadcrumbs } from '@/components/seo/breadcrumbs'
import { groupHref } from '@/lib/events/href'
import { getT } from '@/lib/i18n/server'
import { getMemberBySlug, getMemberSlugById } from '@/lib/members/queries'
import { MemberView } from './member-view'
import { SoloView } from './solo-view'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT()
  const { slug } = await params
  const member = await getMemberBySlug(slug)
  if (!member) return { title: t('Artist not found · KStage') }
  const group = member.groups
  const context = group && !group.is_solo ? ` (${group.name})` : ''
  return {
    title: t('{name} — profile & schedule', { name: member.stage_name }),
    description: t('{name} — upcoming events, MVs and profile on KStage.', {
      name: member.stage_name + context,
    }),
    alternates: { canonical: `/artists/${slug}` },
    openGraph: {
      title: t('{name} — profile & schedule', { name: member.stage_name }),
      description: t('{name} on KStage.', { name: member.stage_name + context }),
    },
  }
}

export default async function ArtistPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  // `notFound` et `redirect` doivent tomber avant tout envoi de HTML : ce sont
  // les seules attentes de la page, le reste arrive au fil de l'eau (`Suspense`).
  const [t, member] = await Promise.all([getT(), getMemberBySlug(slug)])
  if (!member) notFound()

  // Une personne, une page : sa fiche de groupe mène à sa fiche principale.
  if (member.canonical_id) {
    const canonicalSlug = await getMemberSlugById(member.canonical_id)
    if (canonicalSlug && canonicalSlug !== slug) redirect(`/artists/${canonicalSlug}`)
  }

  const group = member.groups
  const View = group.is_solo ? SoloView : MemberView
  return (
    <PageRails
      right={
        <RailStack>
          <SpotlightBlock excludeSlug={group.slug} />
          <DebutClassBlock debutDate={group.debut_date} excludeId={group.id} />
        </RailStack>
      }
    >
      <Breadcrumbs
        trail={[
          { name: t('Home'), path: '/' },
          { name: t('Groups'), path: '/groups' },
          ...(group.is_solo ? [] : [{ name: group.name, path: groupHref(group) }]),
          { name: member.stage_name, path: `/artists/${slug}` },
        ]}
      />
      <View member={member} group={group} />
    </PageRails>
  )
}
