import type { ReactNode } from 'react'
import { ChevronRightIcon, SearchIcon } from 'lucide-react'
import { ContentEvents } from '@/components/admin/content-events'
import { ContentGroup } from '@/components/admin/content-group'
import { PhotoList } from '@/components/admin/photo-list'
import { searchContent } from '@/lib/admin/content'
import { requireAdminPage } from '@/lib/auth/require-admin'
import { setGroupImage } from '@/lib/groups/banner-actions'
import { setMemberPhoto } from '@/lib/members/actions'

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
        <ul className="text-muted-foreground mt-6 space-y-2 text-sm">
          <li>Un titre faux ou un événement qui n’existe pas : corrige-le ou masque-le.</li>
          <li>Une photo ratée : colle l’adresse d’une meilleure image.</li>
          <li>Un bandeau mal cadré : déplace-le à la main.</li>
        </ul>
      )}
    </>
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
            />
            {groups.map((group) => (
              <ContentGroup key={group.id} group={group} />
            ))}
          </div>
        </Block>
      )}
      {members.length > 0 && (
        <Block title="Photos" count={members.length}>
          <PhotoList items={members} onSave={setMemberPhoto} />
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
