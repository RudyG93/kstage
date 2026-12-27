import { LegalPage } from '@/components/layout/legal-page'
import { getLocale } from '@/lib/i18n/server'
import * as en from './_texts/en'
import * as es from './_texts/es'
import * as fr from './_texts/fr'
import * as id from './_texts/id'
import * as ja from './_texts/ja'
import * as ko from './_texts/ko'
import * as pt from './_texts/pt'

const TEXTS = { en, fr, es, pt, id, ko, ja }

export async function generateMetadata() {
  return { title: TEXTS[await getLocale()].title }
}

export default async function PrivacyPage() {
  const { title, updated, Text } = TEXTS[await getLocale()]
  return (
    <LegalPage title={title} updated={updated}>
      <Text />
    </LegalPage>
  )
}
