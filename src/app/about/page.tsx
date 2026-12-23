import { LegalPage } from '@/components/layout/legal-page'
import { getLocale } from '@/lib/i18n/server'

const TITLES = { en: 'About KStage', fr: 'À propos de KStage' }

export async function generateMetadata() {
  return { title: TITLES[await getLocale()] }
}

export default async function AboutPage() {
  const locale = await getLocale()
  return <LegalPage title={TITLES[locale]}>{locale === 'fr' ? <French /> : <English />}</LegalPage>
}

function English() {
  return (
    <>
      <p>
        KStage is an independent k-pop calendar that tracks releases, music videos, music shows,
        birthdays, and debut anniversaries — so you never miss a drop from the groups you follow.
      </p>
      <p>
        It started as a personal project by a fan who wanted a single, clean place to keep up with
        the constant stream of releases. Follow your favorite groups, get reminders, and keep the
        music videos you like in one place.
      </p>
      <h2>Where the data comes from</h2>
      <p>
        Events and metadata are aggregated from public sources (official channels, broadcasters, and
        community trackers) and normalized for consistency. Mistakes happen — if you spot one, use
        the <strong>Feedback</strong> link at the bottom of any page to send a fix.
      </p>
      <p>
        KStage is a fan-made, non-commercial project and is not affiliated with any of the agencies
        or artists listed.
      </p>
    </>
  )
}

function French() {
  return (
    <>
      <p>
        KStage est un calendrier K-pop indépendant. Il suit les sorties, les clips, les émissions
        musicales, les concerts et les anniversaires, pour que tu ne rates rien de tes groupes.
      </p>
      <p>
        C’est un projet personnel, lancé par un fan qui voulait un seul endroit, simple et clair,
        pour suivre un flot continu de sorties. Suis tes groupes, reçois des rappels et garde les
        clips que tu aimes.
      </p>
      <h2>D’où viennent les données</h2>
      <p>
        Les dates viennent de sources publiques (chaînes officielles, diffuseurs, sites de la
        communauté), puis sont mises en forme. Une erreur ? Utilise le lien{' '}
        <strong>Un avis ?</strong> en bas de chaque page.
      </p>
      <p>
        KStage est un projet de fan, non commercial, sans lien avec les agences ou les artistes
        cités.
      </p>
    </>
  )
}
