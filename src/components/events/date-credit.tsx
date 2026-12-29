import { wikiPageUrl } from '@/lib/scrapers/kpop-wiki/client'
import { useT } from '#i18n'

/** D'où viennent les dates d'une page, une fois, en bas. */
export function DateCredit({ of }: { of: 'concerts' | 'releases' }) {
  const t = useT()
  const wiki = <SourceAnchor href="https://kpop.fandom.com">Kpop Wiki</SourceAnchor>
  // Même licence, deux versions : 3.0 chez Fandom, 4.0 chez Wikipedia.
  const wikiLicence = <Licence version="3.0" />
  return (
    <p className="text-faint text-xs">
      {of === 'concerts'
        ? t.rich('Dates from {wiki}, under {licence}, from {soompi} and from {kopis}.', {
            wiki,
            licence: wikiLicence,
            // La mention exigée par KOPIS, sous peine de couper la clé.
            kopis: (
              <SourceAnchor href="https://www.kopis.or.kr">
                (재)예술경영지원센터 공연예술통합전산망 (www.kopis.or.kr)
              </SourceAnchor>
            ),
            soompi: <SourceAnchor href="https://www.soompi.com">Soompi</SourceAnchor>,
          })
        : t.rich('Dates from {wiki} and {wikipedia}, under {licence}, and from Kpop Official.', {
            wiki,
            wikipedia: <SourceAnchor href="https://en.wikipedia.org">Wikipedia</SourceAnchor>,
            licence: (
              <>
                {wikiLicence} / <Licence version="4.0" />
              </>
            ),
          })}
    </p>
  )
}

/** Page d'un comeback : ses titres et ses vidéos viennent de cette page du wiki. */
export function WikiCredit({ page }: { page: string }) {
  const t = useT()
  return (
    <p className="text-faint text-xs">
      {t.rich('Track list and videos from {wiki}, under {licence}.', {
        wiki: <SourceAnchor href={wikiPageUrl(page)}>Kpop Wiki</SourceAnchor>,
        licence: <Licence version="3.0" />,
      })}
    </p>
  )
}

function Licence({ version }: { version: '3.0' | '4.0' }) {
  return (
    <SourceAnchor href={`https://creativecommons.org/licenses/by-sa/${version}/`}>
      {`CC BY-SA ${version}`}
    </SourceAnchor>
  )
}

function SourceAnchor({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="underline underline-offset-4"
    >
      {children}
    </a>
  )
}
