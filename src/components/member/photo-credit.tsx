import { getT } from '@/lib/i18n/server'
import type { PhotoCredit as Credit } from '@/lib/images/portraits'

/**
 * L'auteur et la licence d'une photo libre : c'est la condition pour l'afficher.
 * Les vignettes mènent à cette page, où le crédit se lit.
 */
export async function PhotoCredit({ credit }: { credit: unknown }) {
  if (!isCredit(credit)) return null
  const t = await getT()
  return (
    <p className="text-muted-foreground text-xs">
      <Source href={credit.sourceUrl}>{t('Photo: {author}', { author: credit.author })}</Source>
      {', '}
      {credit.licenseUrl ? (
        <Source href={credit.licenseUrl}>{credit.license}</Source>
      ) : (
        credit.license
      )}
      {', '}
      {t('cropped')}
    </p>
  )
}

function Source({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="hover:text-foreground underline underline-offset-2 transition-colors"
    >
      {children}
    </a>
  )
}

/** Lu en base, écrit depuis un site tiers : les adresses doivent être de vraies adresses web. */
function isCredit(value: unknown): value is Credit {
  const { author, license, sourceUrl, licenseUrl } = (value ?? {}) as Partial<Credit>
  const isWeb = (url: unknown) => typeof url === 'string' && /^https?:\/\//.test(url)
  return !!author && !!license && isWeb(sourceUrl) && (licenseUrl === null || isWeb(licenseUrl))
}
