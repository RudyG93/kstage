import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Contrat de confiance : un event `hidden=true` (masqué depuis l'admin) ne doit
// JAMAIS fuir vers une surface user-facing. Toute lecture publique de la table
// `events` doit filtrer `hidden`. Cette garde échoue si une nouvelle requête
// `.from('events')` oublie le filtre — c'est exactement la classe de bug qui
// avait laissé 13 surfaces exposées (push, digest, iCal, sitemap, page MV, Top
// Rated, compteurs, images OG).

const SRC = resolve(process.cwd(), 'src')

// Fichiers où `.from('events')` est une ÉCRITURE (scrapers, actions, ingest) ou
// une lecture ADMIN (qui DOIT voir les masqués). Y ajouter tout nouveau
// writer/admin sciemment — ne jamais y mettre une lecture user-facing.
const EXEMPT = new Set([
  'lib/events/actions.ts',
  // Recherche de l'administration : les masqués y sont, pour les remettre.
  'lib/admin/content.ts',
  'lib/scrapers/debuts/ingest.ts',
  'lib/scrapers/music-shows/stage-links.ts',
  // Reconstruction post-diffusion : crée les passages, pose stage_url et
  // recopie le numéro d'épisode. Écritures — un passage masqué doit rester
  // aligné sur son épisode, il n'est simplement plus affiché.
  'lib/scrapers/music-shows/aired-lineups.ts',
  'lib/scrapers/music-shows/episode-authority.ts',
  // Compare le programme lu à celui de la semaine passée, masqués compris.
  'lib/scrapers/music-shows/leftover.ts',
  // Une émission annulée emporte tout son programme, passages masqués compris.
  'lib/scrapers/music-shows/preemptions.ts',
  'app/api/cron/scrape-music-shows/route.ts',
  'lib/scrapers/youtube.ts',
  'lib/scrapers/comeback-ingest.ts',
  // Lecture filtrée sur `hidden` ; c'est l'UPDATE du lien qui tombe ici.
  'lib/scrapers/teaser-ingest.ts',
  'lib/scrapers/apple-music.ts',
  // Lit les clips et les passages visibles ; c'est le retrait d'une vidéo morte qui tombe ici.
  'lib/scrapers/dead-clips.ts',
  // Un clip masqué est connu : le wiki le cite, mais il a été écarté exprès.
  'lib/scrapers/mv-recovery.ts',
  // Lit les sorties visibles ; ne regarde tout que pour savoir si une adresse est prise.
  'lib/scrapers/release-pages.ts',
  // Compare aux masqués, pour ne pas ramener un concert retiré à la main.
  'lib/scrapers/kopis/concerts.ts',
  // Promotion d'un membre en soliste : la LECTURE (`eventsANommer`, les events
  // du groupe qui nomment la personne) filtre bien `hidden` — un event masqué
  // ne doit pas changer de fiche en silence. C'est l'UPDATE qui suit, un
  // déplacement de `group_id`, qui tombe ici : une écriture, pas une surface.
  'lib/scrapers/debuts/member-events.ts',
])

function walk(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full)
  }
  return out
}

const NEEDLE = ".from('events')"

describe('events.hidden filtré sur toute lecture publique', () => {
  const readers = walk(SRC)
    .map((file) => ({
      rel: relative(SRC, file).replace(/\\/g, '/'),
      content: readFileSync(file, 'utf8'),
    }))
    .filter(({ rel, content }) => content.includes(NEEDLE) && !EXEMPT.has(rel))

  it('couvre au moins les lecteurs publics connus (garde contre un EXEMPT trop large)', () => {
    expect(readers.length).toBeGreaterThanOrEqual(9)
  })

  for (const { rel, content } of readers) {
    it(`${rel} filtre hidden sur chaque .from('events')`, () => {
      let idx = content.indexOf(NEEDLE)
      while (idx !== -1) {
        // La chaîne query-builder tient largement dans 700 caractères.
        const window = content.slice(idx, idx + 700)
        expect(window, `.from('events') sans filtre hidden dans ${rel}`).toMatch(/hidden/)
        idx = content.indexOf(NEEDLE, idx + 1)
      }
    })
  }
})
