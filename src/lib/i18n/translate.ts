import { createElement, Fragment, type ReactNode } from 'react'
import { INTL_LOCALES, type Locale } from './config'
import type { fr } from './fr'

/** Un texte du site. Oublier sa traduction est une erreur de compilation. */
type Message = keyof typeof fr
export type Dictionary = Record<Message, string>

/** `Vars<'Hi {name}'>` → `'name'` : les trous à remplir dans un texte. */
type Vars<M extends string> = M extends `${string}{${infer Name}}${infer Rest}`
  ? Name | Vars<Rest>
  : never
type Fill<M extends string, V> = [Vars<M>] extends [never] ? [] : [values: Record<Vars<M>, V>]

/** Texte sans trou : le seul qu'on peut ranger dans une constante et traduire plus tard. */
export type PlainMessage = { [M in Message]: [Vars<M>] extends [never] ? M : never }[Message]

export interface Translate {
  /** `t('Hi {name}', { name })` */
  <M extends Message>(message: M, ...fill: Fill<M, string | number>): string
  /** Comme `t`, mais les trous reçoivent du JSX : un lien au milieu d'une phrase. */
  rich<M extends Message>(message: M, ...fill: Fill<M, ReactNode>): ReactNode
  /** `t.count(n, '{n} event', '{n} events')` : `{n}` est rempli tout seul. */
  count(n: number, one: Message, many: Message, values?: Record<string, string | number>): string
  locale: Locale
}

const HOLE = /\{(\w+)\}/

/** En français, « : », « ! », « ? » et les guillemets ne passent pas seuls à la ligne. */
const keepTogether = (text: string) =>
  text.replace(/ (?=[:;!?»%])/g, '\u00a0').replace(/« /g, '«\u00a0')

/** « Yves », mais « Yeonjun » ; « Onew », mais « ONEUS » et « ONE PACT », qui se disent « oua ». */
const VOWEL = /^(?!one(?:us)?\b)(?:[aeiouàâäéèêëîïôöùûü]|y(?![aeiou]))/i
/** « Les clips de » + « IVE » → « Les clips d’IVE ». */
const elide = (parts: readonly unknown[]) =>
  parts.map((part, i) => {
    const next = parts[i + 1]
    const isBeforeName = i % 2 === 0 && typeof next === 'string' && VOWEL.test(next)
    return isBeforeName ? String(part).replace(/\bde $/, 'd’') : part
  })

export function createTranslate(locale: Locale, dictionary: Dictionary | null): Translate {
  const plurals = new Intl.PluralRules(INTL_LOCALES[locale])
  // Pas de dictionnaire en anglais : le texte du code est déjà le bon.
  const find = (message: string) => {
    const text = dictionary?.[message as Message] ?? message
    return locale === 'fr' ? keepTogether(text) : text
  }
  const fill = (message: string, values: Record<string, unknown> = {}) => {
    const parts = find(message)
      .split(HOLE)
      .map((part, i) => (i % 2 ? values[part] : part))
    return locale === 'fr' ? elide(parts) : parts
  }

  const t = (message: string, values?: Record<string, unknown>) => fill(message, values).join('')
  return Object.assign(t, {
    locale,
    rich: (message: string, values?: Record<string, unknown>) =>
      fill(message, values).map((part, i) =>
        createElement(Fragment, { key: i }, part as ReactNode),
      ),
    count: (n: number, one: string, many: string, values?: Record<string, unknown>) =>
      t(plurals.select(n) === 'one' ? one : many, { n, ...values }),
  }) as Translate
}
