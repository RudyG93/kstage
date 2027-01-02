// Ce qu'un visiteur trouve vraiment, vérifié avec ses yeux : la clé publique, la
// recherche, la vraie page. Les autres contrôles lisent la base avec tous les
// droits : ils ont vu A2O LITE et oftheblue « ajoutés », alors que personne ne
// pouvait les trouver (retour Rudy, 2026-12-24).
import { groupHref } from '@/lib/events/href'
import { normalize } from '@/lib/scrapers/group-match'
import { rankGroups } from '@/lib/search/resolve'
import { SITE_URL } from '@/lib/site'
import { getYoutubeFans } from '@/lib/sources/queries'
import { createPublicClient } from '@/lib/supabase/public'
import { USER_AGENT } from '@/lib/user-agent'
import { SAMPLE_MAX, type HealthCheck, type HealthContext } from './context'
import { fetchAllRows } from '@/lib/supabase/paginate'

const RECENT_DAYS = 30
const MAX_PAGES = 20
/**
 * Une page neuve demande treize lectures à la base. Vingt d'un coup la figeaient dix
 * secondes, pour tout le monde (2026-12-27, trois fois en une heure).
 */
const PAGES_AT_ONCE = 2

/** Le titre de la page porte-t-il ce nom ? Une page d'erreur en a un autre. */
export function pageNames(html: string, name: string): boolean {
  const headings = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((match) =>
    match[1]
      .replace(/<[^>]+>/g, '')
      .replace(/&#x27;|&#39;/g, "'")
      .replace(/&amp;/g, '&'),
  )
  return headings.some((heading) => normalize(heading) === normalize(name))
}

async function pageProblem(group: { name: string; slug: string; artist_slug: string | null }) {
  const href = groupHref(group)
  try {
    const res = await fetch(SITE_URL + href, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) return `sa page ne s’ouvre pas (${res.status})`
    return pageNames(await res.text(), group.name) ? null : 'sa page n’affiche pas son nom'
  } catch {
    // Coupure réseau du robot, pas une panne du site : il repasse demain.
    return null
  }
}

async function imageProblem(url: string | null) {
  if (!url) return null
  const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(8_000) }).catch(
    () => null,
  )
  return res && !res.ok ? `son image ne s’ouvre pas (${res.status})` : null
}

export async function whatVisitorsFind(ctx: HealthContext): Promise<HealthCheck[]> {
  const [groups, subs] = await Promise.all([
    fetchAllRows((from, to) =>
      createPublicClient()
        .from('groups')
        .select('id, name, slug, artist_slug, image_url, name_aliases')
        .order('id')
        .range(from, to),
    ),
    getYoutubeFans(),
  ])
  const seen = new Map(groups.map((group) => [group.id, group]))
  const problems: string[] = []

  for (const group of ctx.groups) {
    if (!seen.has(group.id))
      problems.push(`${group.name} : invisible${group.image_url ? '' : ', il lui faut une image'}`)
  }
  for (const group of seen.values()) {
    if (!rankGroups([...seen.values()], subs, group.name, 5).includes(group))
      problems.push(`${group.name} : la recherche ne le trouve pas`)
  }

  // Les nouveaux, un par un : ce sont eux qu'on vient chercher après un ajout.
  const since = new Date(ctx.now.getTime() - RECENT_DAYS * 86_400_000).toISOString()
  const clips = new Set(ctx.mvRows.filter((row) => row.type === 'mv').map((row) => row.group_id))
  const recent = ctx.groups
    .filter((group) => group.created_at >= since && seen.has(group.id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, MAX_PAGES)
  const check = async (group: (typeof recent)[number]) => {
    const debuted = !group.debut_date || group.debut_date <= ctx.today
    const found = await Promise.all([
      pageProblem(group),
      imageProblem(group.image_url),
      // Une sous-unité comme Moon montre les clips parus sous le nom de tripleS.
      debuted && !group.part_of && !clips.has(group.id) ? 'pas encore de clip' : null,
    ])
    const what = found.filter((problem) => problem !== null)
    return what.length > 0 ? [`${group.name} : ${what.join(', ')}`] : []
  }
  const checked: string[] = []
  for (let i = 0; i < recent.length; i += PAGES_AT_ONCE) {
    const some = recent.slice(i, i + PAGES_AT_ONCE)
    checked.push(...(await Promise.all(some.map(check))).flat())
  }
  problems.unshift(...checked)

  return [
    {
      id: 'unseen_by_visitors',
      label: 'Artistes qu’un visiteur trouve mal',
      severity: 'warn',
      count: problems.length,
      sample: problems.slice(0, SAMPLE_MAX),
    },
  ]
}
