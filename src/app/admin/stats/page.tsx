import { AdminSection } from '@/components/admin/admin-section'
import { adminDate, adminNumber } from '@/lib/admin/format'
import { getActivationStats, getKpiStats } from '@/lib/analytics/admin'
import { requireAdminPage } from '@/lib/auth/require-admin'

export const metadata = { title: 'Chiffres' }

export default async function AdminStatsPage() {
  await requireAdminPage()
  const [kpi, activation] = await Promise.all([getKpiStats(), getActivationStats()])

  return (
    <>
      <h1 className="font-heading mt-6 text-2xl font-bold tracking-tight">Chiffres</h1>
      {!kpi && <p className="text-destructive mt-4 text-sm">Les chiffres sont illisibles.</p>}
      {kpi && (
        <>
          <AdminSection title="Visiteurs avec un compte">
            <Tiles>
              <Tile
                label="Comptes"
                value={kpi.users.total}
                note={`${kpi.users.last30} ce mois-ci`}
              />
              <Tile
                label="Actifs sur 7 jours"
                value={kpi.usage.wau}
                note={`${kpi.usage.mau} sur 30 jours`}
              />
              <Tile
                label="Suivent un groupe"
                value={kpi.engagement.usersWithFollow}
                note={`${kpi.engagement.followsTotal} suivis au total`}
              />
              <Tile
                label="Notifications activées"
                value={kpi.engagement.pushUsers}
                note={`${kpi.engagement.pushSubscriptions} appareil(s)`}
              />
            </Tiles>
          </AdminSection>
          <AdminSection title="Le site">
            <Tiles>
              <Tile label="Groupes et solistes" value={kpi.catalog.groups} />
              <Tile label="Artistes" value={kpi.catalog.members} />
              <Tile label="Clips" value={kpi.catalog.visibleMvs} />
              <Tile
                label="Événements à venir"
                value={kpi.catalog.upcomingEvents}
                note={`${kpi.catalog.groupsWithUpcoming} groupes concernés`}
              />
            </Tiles>
          </AdminSection>
        </>
      )}

      {activation && (
        <>
          <AdminSection
            title="Le parcours d’un visiteur"
            hint="Combien de fois chaque étape a été franchie."
          >
            <table className="bg-card w-full overflow-hidden rounded-xl border text-sm">
              <thead>
                <tr className="text-muted-foreground border-b text-xs">
                  <th className="px-4 py-2 text-left font-medium">Étape</th>
                  <th className="px-2 py-2 text-right font-medium">7 jours</th>
                  <th className="px-4 py-2 text-right font-medium">30 jours</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {activation.funnel.map((step) => (
                  <tr key={step.event}>
                    <td className="px-4 py-2">{step.label}</td>
                    <td className="tabular px-2 py-2 text-right font-semibold">
                      {adminNumber(step.last7)}
                    </td>
                    <td className="tabular text-muted-foreground px-4 py-2 text-right">
                      {adminNumber(step.last30)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminSection>

          {activation.emptySearches.length > 0 && (
            <AdminSection
              title="Cherché, pas trouvé"
              hint="Les dernières recherches sans résultat : des artistes à ajouter, peut-être."
            >
              <ul className="bg-card divide-y rounded-xl border">
                {activation.emptySearches.map((search, i) => (
                  <li key={`${search.at}-${i}`} className="flex gap-3 px-4 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate font-medium">{search.q}</span>
                    <span className="text-muted-foreground shrink-0 text-xs leading-5">
                      {adminDate(search.at)}
                    </span>
                  </li>
                ))}
              </ul>
            </AdminSection>
          )}

          <AdminSection title="Notifications envoyées sur 7 jours">
            {activation.notifSent.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucune.</p>
            ) : (
              <Tiles>
                {activation.notifSent.map(({ kind, count }) => (
                  <Tile key={kind} label={NOTIFICATIONS[kind] ?? kind} value={count} />
                ))}
              </Tiles>
            )}
          </AdminSection>
        </>
      )}
    </>
  )
}

const NOTIFICATIONS: Record<string, string> = {
  digest: 'Résumé du jour',
  day_before: 'Veille d’une sortie',
  day_of: 'Jour d’une sortie',
}

function Tiles({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{children}</div>
}

function Tile({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="bg-card rounded-xl border p-3">
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="tabular mt-1 text-2xl font-bold">{adminNumber(value)}</p>
      {note && <p className="text-muted-foreground mt-0.5 text-xs">{note}</p>}
    </div>
  )
}
