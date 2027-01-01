// Lire une page web : ses éléments, leurs attributs, leur texte.
import { parse, type DefaultTreeAdapterTypes as Tree } from 'parse5'

/** Tous les éléments, à toute profondeur, dans l'ordre de la page. */
export function elementsIn(page: string | Tree.Element): Tree.Element[] {
  const found: Tree.Element[] = []
  const visit = (node: Tree.Node) => {
    if (!('childNodes' in node)) return
    for (const child of node.childNodes) {
      if ('tagName' in child) found.push(child)
      visit(child)
    }
  }
  visit(typeof page === 'string' ? parse(page) : page)
  return found
}

export const attribute = (element: Tree.Element, name: string): string | undefined =>
  element.attrs.find((attr) => attr.name === name)?.value

export const hasClass = (element: Tree.Element, name: string): boolean =>
  (attribute(element, 'class') ?? '').split(/\s+/).includes(name)

export function textOf(node: Tree.Node): string {
  if ('value' in node) return node.value
  return 'childNodes' in node ? node.childNodes.map(textOf).join('') : ''
}
