export interface EventSource {
  label: string
  href: string
}

// Seulement les pages qui parlent de CETTE sortie ou de CE concert. Wikipedia n'a
// qu'une page pour toute l'année, et on ne renvoie pas vers un site concurrent
// (Kpop Official, décision produit) : un nom sans lien n'aide personne. Ces deux-là
// sont crédités une fois, en bas de page.
const LABELS: Record<string, string> = {
  'kpop.fandom.com': 'Kpop Wiki',
  'www.kopis.or.kr': 'KOPIS',
  'www.youtube.com': 'YouTube',
  'youtube.com': 'YouTube',
  'youtu.be': 'YouTube',
}

/** La page à ouvrir pour vérifier, d'après l'URL de l'event. `null` : rien d'utile à ouvrir. */
export function eventSource(url: string | null): EventSource | null {
  if (!url?.startsWith('https://') || !URL.canParse(url)) return null
  const label = LABELS[new URL(url).host]
  return label ? { label, href: url } : null
}
