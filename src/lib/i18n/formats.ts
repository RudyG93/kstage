/** Au-delà, on repart de zéro : le fuseau vient du visiteur, et un serveur vit longtemps. */
const MOST = 300

/**
 * Construire un format coûte cinquante fois plus que s'en servir (45 µs contre 1). Le calendrier
 * en construisait un par date lue, et y passait la moitié de son temps sur un téléphone : chaque
 * forme n'est construite qu'une fois.
 */
function builtOnce<Options, Format>(build: (tag: string, options?: Options) => Format) {
  const known = new Map<string, Format>()
  return (tag: string, options?: Options): Format => {
    const key = tag + JSON.stringify(options)
    const kept = known.get(key)
    if (kept) return kept
    const format = build(tag, options)
    if (known.size >= MOST) known.clear()
    known.set(key, format)
    return format
  }
}

export const dateFormat = builtOnce(
  (tag, options?: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(tag, options),
)

export const numberFormat = builtOnce(
  (tag, options?: Intl.NumberFormatOptions) => new Intl.NumberFormat(tag, options),
)

/** Le nom des pays dans une langue : `countryNames('fr').of('JP')`. */
export const countryNames = builtOnce(
  (tag, options?: Partial<Intl.DisplayNamesOptions>) =>
    new Intl.DisplayNames(tag, { type: 'region', ...options }),
)
