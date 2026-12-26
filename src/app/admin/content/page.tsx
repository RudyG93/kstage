import type { ReactNode } from 'react'
import { ChevronRightIcon, SearchIcon } from 'lucide-react'
import { AdminSection } from '@/components/admin/admin-section'
import { ContentEvents } from '@/components/admin/content-events'
import { ContentGroup } from '@/components/admin/content-group'
import { MissingPortraits } from '@/components/admin/missing-portraits'
import { MissingTickets } from '@/components/admin/missing-tickets'
import { PhotoList } from '@/components/admin/photo-list'
import { searchContent } from '@/lib/admin/content'
import { getMissingPortraits } from '@/lib/admin/portraits'
import { getToursWithoutTickets } from '@/lib/admin/tickets'
import { requireAdminPage } from '@/lib/auth/require-admin'
import { setGroupImage, uploadGroupImage } from '@/lib/groups/banner-actions'
import { setMemberPhoto, uploadMemberPhoto } from '@/lib/members/actions'

export const metadata = { title: 'Contenu' }

const MIN_LENGTH = 2

export default async function AdminContentPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>
}) {
  await requireAdminPage()
  const query = ((await searchParams).q ?? '').trim()

  return (
    <>
      <h1 className="font-heading mt-6 text-2xl font-bold tracking-tight">Contenu</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        Cherche un groupe, un artiste ou un titre : tout ce qui se corrige apparaît.
      </p>
      <form method="get" role="search" className="relative mt-4">
        <SearchIcon
          className="text-muted-foreground absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
          aria-hidden
        />
        <input
          type="search"
          name="q"
          key={query}
          defaultValue={query}
          placeholder="aespa, Karina, Whiplash…"
          aria-label="Chercher un groupe, un artiste ou un titre"
          className="border-input bg-card focus-visible:ring-ring/50 h-12 w-full rounded-xl border pr-3 pl-10 text-base outline-none focus-visible:ring-2"
        />
      </form>
      {query.length >= MIN_LENGTH ? (
        <Results query={query} />
      ) : (
        <>
          <WithoutTickets />
          <WithoutPortrait />
        </>
      )}
    </>
  )
}

async function WithoutTickets() {
  const tours = await getToursWithoutTickets()
  if (tours.length === 0) return null
  return (
    <AdminSection
      title="Concerts proches sans billets"
      count={tours.length}
      hint="Les trois prochains mois. Colle la page où les billets se vendent : elle vaut pour toute la ligne."
    >
      <MissingTickets tours={tours} />
    </AdminSection>
  )
}

async function WithoutPortrait() {
  const groups = await getMissingPortraits()
  const count = groups.reduce((sum, group) => sum + group.members.length, 0)
  if (count === 0) return null
  return (
    <AdminSection
      title="Sans portrait"
      count={count}
      hint="Ouvre un groupe : touche une image tirée de ses vidéos officielles, ou envoie la tienne."
    >
      <MissingPortraits groups={groups} />
    </AdminSection>
  )
}

async function Results({ query }: { query: string }) {
  const { groups, members, events } = await searchContent(query)
  if (groups.length + members.length + events.length === 0) {
    return <p className="text-muted-foreground mt-6 text-sm">Rien trouvé pour « {query} ».</p>
  }
  // `key` : une nouvelle recherche repart de zéro, sans garder les saisies en cours.
  return (
    <div key={query}>
      {groups.length > 0 && (
        <Block title="Groupes" count={groups.length}>
          <div className="space-y-3">
            <PhotoList
              items={groups.map(({ id, name, image_url }) => ({
                id,
                name,
                detail: image_url ? 'Image du groupe' : 'Sans image, donc invisible',
                photo: image_url,
              }))}
              onSave={setGroupImage}
              onUpload={uploadGroupImage}
            />
            {groups.map((group) => (
              <ContentGroup key={group.id} group={group} />
            ))}
          </div>
        </Block>
      )}
      {members.length > 0 && (
        <Block title="Photos" count={members.length}>
          <PhotoList items={members} onSave={setMemberPhoto} onUpload={uploadMemberPhoto} />
        </Block>
      )}
      {events.length > 0 && (
        <Block title="Événements" count={events.length} open>
          <p className="text-muted-foreground mb-3 text-sm">
            Du plus lointain au plus ancien. Masquer retire du site sans rien effacer.
          </p>
          <ContentEvents events={events} />
        </Block>
      )}
    </div>
  )
}

/** Trois lignes ou moins s'affichent d'office ; une longue liste attend un clic. */
function Block({
  title,
  count,
  open = count <= 3,
  children,
}: {
  title: string
  count: number
  open?: boolean
  children: ReactNode
}) {
  return (
    <details className="group mt-6" open={open}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-base font-semibold [&::-webkit-details-marker]:hidden">
        <ChevronRightIcon
          className="text-muted-foreground size-4 transition-transform group-open:rotate-90"
          aria-hidden
        />
        {title}
        <span className="tabular text-muted-foreground text-sm font-normal">{count}</span>
      </summary>
      <div className="mt-1">{children}</div>
    </details>
  )
}
