import { LegalPage } from '@/components/layout/legal-page'
import { getLocale } from '@/lib/i18n/server'

const TITLES = { en: 'About KStage', fr: 'À propos de KStage', ja: 'KStageについて' }
const TEXTS = { en: English, fr: French, ja: Japanese }

export async function generateMetadata() {
  return { title: TITLES[await getLocale()] }
}

export default async function AboutPage() {
  const locale = await getLocale()
  const Text = TEXTS[locale]
  return (
    <LegalPage title={TITLES[locale]}>
      <Text />
    </LegalPage>
  )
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
        Some portraits come from <a href="https://commons.wikimedia.org">Wikimedia Commons</a> under
        a free license. The photographer and the license are named at the bottom of the artist’s
        page.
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
        Certains portraits viennent de <a href="https://commons.wikimedia.org">Wikimedia Commons</a>
        , sous licence libre. L’auteur et la licence sont indiqués en bas de la page de l’artiste.
      </p>
      <p>
        KStage est un projet de fan, non commercial, sans lien avec les agences ou les artistes
        cités.
      </p>
    </>
  )
}

function Japanese() {
  return (
    <>
      <p>
        KStageは、個人が運営するK-POPカレンダーです。リリース、MV、音楽番組、コンサート、誕生日をまとめて、好きなグループの予定を見逃さないようにします。
      </p>
      <p>
        次々と出る新曲を、ひとつの場所ですっきり追いかけたい。そんなひとりのファンが始めたプロジェクトです。グループをフォローして、通知を受け取り、気に入ったMVを保存できます。
      </p>
      <h2>データの出どころ</h2>
      <p>
        日程は、公式チャンネル、放送局、ファンコミュニティなどの公開情報を集めて整えたものです。間違いを見つけたら、ページ下の
        <strong>ご意見</strong>から教えてください。
      </p>
      <p>
        アーティスト写真の一部は、自由に使えるライセンスで公開されている
        <a href="https://commons.wikimedia.org">ウィキメディア・コモンズ</a>
        のものです。撮影者とライセンスは、各アーティストのページ下に記載しています。
      </p>
      <p>
        KStageは非営利のファンプロジェクトです。掲載している事務所やアーティストとは関係ありません。
      </p>
    </>
  )
}
