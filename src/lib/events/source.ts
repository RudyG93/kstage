export interface EventSource {
  label: string
  /** `null` : source nommée, sans lien. */
  href: string | null
}

// On ne renvoie pas vers un site concurrent (décision produit) : Kpop Official
// est nommé sans lien. Les wikis, eux, l'exigent : leur licence (CC BY-SA)
// demande un lien vers la page d'origine.
const SOURCES: Record<string, { label: string; linked: boolean }> = {
  'kpop.fandom.com': { label: 'Kpop Wiki', linked: true },
  'en.wikipedia.org': { label: 'Wikipedia', linked: true },
  'www.youtube.com': { label: 'YouTube', linked: true },
  'youtube.com': { label: 'YouTube', linked: true },
  'youtu.be': { label: 'YouTube', linked: true },
  'kpopofficial.com': { label: 'Kpop Official', linked: false },
}

/** D'où vient une date, d'après l'URL de l'event. `null` si on ne sait pas le dire. */
export function eventSource(url: string | null): EventSource | null {
  if (!url?.startsWith('https://') || !URL.canParse(url)) return null
  const source = SOURCES[new URL(url).host]
  return source ? { label: source.label, href: source.linked ? url : null } : null
}
