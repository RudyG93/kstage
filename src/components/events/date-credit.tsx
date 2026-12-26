import { useT } from '#i18n'

/** D'où viennent les dates d'une page, une fois, en bas. */
export function DateCredit({ of }: { of: 'concerts' | 'releases' }) {
  const t = useT()
  const wiki = <SourceAnchor href="https://kpop.fandom.com">Kpop Wiki</SourceAnchor>
  const licence = (
    <SourceAnchor href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA</SourceAnchor>
  )
  return (
    <p className="text-faint text-xs">
      {of === 'concerts'
        ? t.rich('Dates from {wiki}, under {licence}, and from {soompi}.', {
            wiki,
            licence,
            soompi: <SourceAnchor href="https://www.soompi.com">Soompi</SourceAnchor>,
          })
        : t.rich('Dates from {wiki} and {wikipedia}, under {licence}, and from Kpop Official.', {
            wiki,
            wikipedia: <SourceAnchor href="https://en.wikipedia.org">Wikipedia</SourceAnchor>,
            licence,
          })}
    </p>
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
