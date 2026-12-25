// Lecture du wikitext de kpop.fandom.com : infobox, tableaux, nettoyage. Pur.

/** Valeur d'un champ d'infobox. Accepte une infobox écrite sur une seule ligne. */
export function infoboxField(wikitext: string, field: string): string | null {
  const start = new RegExp(`\\|\\s*${field}\\s*=`, 'i').exec(wikitext)
  if (!start) return null
  let depth = 0
  let out = ''
  for (let i = start.index + start[0].length; i < wikitext.length; i++) {
    const pair = wikitext.slice(i, i + 2)
    if (pair === '[[' || pair === '{{') {
      depth++
      out += pair
      i++
      continue
    }
    if (pair === ']]' || pair === '}}') {
      if (depth === 0) break
      depth--
      out += pair
      i++
      continue
    }
    if (depth === 0 && (wikitext[i] === '|' || /^\n\s*\|/.test(wikitext.slice(i, i + 40)))) break
    out += wikitext[i]
  }
  return out.trim() || null
}

/** Cibles des liens internes, dans l'ordre : « [[Nayeon (TWICE)|Nayeon]] » → « Nayeon (TWICE) ». */
export function linkTargets(wikitext: string): string[] {
  return [...wikitext.matchAll(/\[\[([^\]|#]+)[^\]]*\]\]/g)].map((m) => m[1].trim())
}

export function stripMarkup(wikitext: string): string {
  return wikitext
    .replace(/<ref[^>]*\/>/gi, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/?(?:nowiki|small|center|span|div)[^>]*>/gi, '')
    .replace(/\{\{WP\|[a-z]+\|([^}|]+)(?:\|([^}]+))?\}\}/gi, (_, page, label) => label ?? page)
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/'{2,}/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]

/** « January 4, 2027 » en tête de texte → « 2027-01-04 ». Mois ou année seuls → null. */
export function parseWikiDate(text: string): string | null {
  const m = /^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/.exec(text)
  if (!m) return null
  const month = MONTHS.indexOf(m[1].toLowerCase())
  const day = Number(m[2])
  if (month === -1 || day < 1 || day > 31) return null
  return `${m[3]}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Toutes les dates complètes d'un texte : « April 1, 2020 (Japan)<br>May 2, 2021 ». */
export function parseWikiDates(text: string): string[] {
  return [...text.matchAll(/[A-Za-z]+\s+\d{1,2},\s*\d{4}/g)].flatMap(
    ([date]) => parseWikiDate(date) ?? [],
  )
}

type Span = { text: string; rows: number }

/**
 * Tableaux wiki → lignes de cellules, `rowspan` et `colspan` dépliés : chaque
 * ligne rendue est complète, même quand la ville n'est écrite qu'une fois pour
 * trois soirs. La 1ʳᵉ ligne est l'en-tête.
 */
export function parseWikiTables(wikitext: string): string[][][] {
  return [...wikitext.matchAll(/\{\|[^\n]*\n([\s\S]*?)\n\|\}/g)].map(([, body]) => {
    const grid: string[][] = []
    let pending: (Span | undefined)[] = []
    for (const block of body.split(/^\|-.*$/m)) {
      const cells = parseCells(block)
      if (cells.length === 0) continue
      const row: string[] = []
      const next: (Span | undefined)[] = []
      let col = 0
      const takePending = () => {
        for (let span = pending[col]; span && span.rows > 0; span = pending[col]) {
          row[col] = span.text
          next[col] = { text: span.text, rows: span.rows - 1 }
          col++
        }
      }
      for (const cell of cells) {
        takePending()
        for (let i = 0; i < cell.colspan; i++) {
          row[col] = cell.text
          next[col] = { text: cell.text, rows: cell.rowspan - 1 }
          col++
        }
      }
      takePending()
      grid.push(row)
      pending = next
    }
    return grid
  })
}

function parseCells(block: string): { text: string; rowspan: number; colspan: number }[] {
  const cells: string[] = []
  for (const line of block.split('\n')) {
    if (/^\s*[|!]/.test(line) && !/^\s*\|[+}]/.test(line)) {
      cells.push(...line.replace(/^\s*[|!]/, '').split(/\|\||!!/))
    } else if (cells.length > 0) {
      cells[cells.length - 1] += `\n${line}` // suite de la cellule précédente
    }
  }
  return cells.map((raw) => {
    // Attributs éventuels avant un « | » simple : `rowspan="2" |Seoul`.
    const attrs = /^([^|[{]*(?:rowspan|colspan|style|class|align|width)[^|[{]*)\|(?!\|)/i.exec(raw)
    const span = (name: string) =>
      Number(new RegExp(`${name}\\s*=\\s*"?(\\d+)`, 'i').exec(attrs?.[1] ?? '')?.[1] ?? 1)
    return {
      text: stripMarkup(attrs ? raw.slice(attrs[0].length) : raw),
      rowspan: span('rowspan'),
      colspan: span('colspan'),
    }
  })
}
