import { LegalPage } from '@/components/layout/legal-page'
import { getLocale } from '@/lib/i18n/server'

const TITLES = { en: 'Terms of Service', fr: 'Conditions d’utilisation', ja: '利用規約' }
const UPDATED = { en: 'June 2026', fr: 'juin 2026', ja: '2026年6月' }
const TEXTS = { en: English, fr: French, ja: Japanese }

export async function generateMetadata() {
  return { title: TITLES[await getLocale()] }
}

export default async function TermsPage() {
  const locale = await getLocale()
  const Text = TEXTS[locale]
  return (
    <LegalPage title={TITLES[locale]} updated={UPDATED[locale]}>
      <Text />
    </LegalPage>
  )
}

function English() {
  return (
    <>
      <p>
        By accessing or using KStage, you agree to these terms. If you do not agree, please do not
        use the service. KStage is an independent, non-commercial project provided for fans.
      </p>

      <h2>Your account</h2>
      <p>
        You are responsible for keeping your login credentials secure and for all activity under
        your account. Choose a username that does not impersonate another person or brand.
      </p>

      <h2>User content</h2>
      <p>
        Comments, suggestions, and other content you submit remain your responsibility. By posting,
        you grant KStage permission to display that content within the service. We may moderate,
        edit, or remove content that breaks these terms or that we consider spam, abusive, illegal,
        or off-topic.
      </p>

      <h2>Acceptable use</h2>
      <ul>
        <li>No spam, harassment, hate speech, or illegal content.</li>
        <li>No attempts to disrupt, overload, or reverse-engineer the service.</li>
        <li>No automated scraping or bulk access without permission.</li>
      </ul>

      <h2>No warranty</h2>
      <p>
        KStage is provided &ldquo;as is&rdquo;, without warranties of any kind. Event dates and
        details are aggregated from public sources and may be incomplete or inaccurate. We are not
        liable for any loss arising from reliance on the information shown.
      </p>

      <h2>Not affiliated</h2>
      <p>
        KStage is a fan-made project and is not affiliated with, endorsed by, or sponsored by any of
        the agencies or artists mentioned. All trademarks belong to their respective owners.
      </p>

      <h2>Changes</h2>
      <p>
        We may update these terms over time. Continued use of KStage after changes means you accept
        the updated terms.
      </p>
    </>
  )
}

function French() {
  return (
    <>
      <p>
        En utilisant KStage, tu acceptes ces conditions. Si tu ne les acceptes pas, n’utilise pas le
        service. KStage est un projet indépendant et non commercial, fait pour les fans.
      </p>
      <h2>Ton compte</h2>
      <p>
        Tu es responsable de la sécurité de tes identifiants et de ce qui est fait avec ton compte.
        Choisis un pseudo qui n’imite pas une autre personne ou une marque.
      </p>
      <h2>Ce que tu publies</h2>
      <p>
        Tes commentaires, tes suggestions et tout ce que tu envoies restent sous ta responsabilité.
        En publiant, tu autorises KStage à les afficher sur le site. Nous pouvons modérer, modifier
        ou retirer ce qui enfreint ces conditions, ou ce que nous jugeons indésirable, abusif,
        illégal ou hors sujet.
      </p>
      <h2>Ce qui est interdit</h2>
      <ul>
        <li>Le spam, le harcèlement, les propos haineux et les contenus illégaux.</li>
        <li>Perturber ou surcharger le service, ou en faire l’ingénierie inverse.</li>
        <li>Collecter les données de façon automatique ou en masse sans autorisation.</li>
      </ul>
      <h2>Aucune garantie</h2>
      <p>
        KStage est fourni « tel quel », sans garantie d’aucune sorte. Les dates et les détails
        viennent de sources publiques et peuvent être incomplets ou inexacts. Nous ne sommes pas
        responsables des pertes liées à l’usage de ces informations.
      </p>
      <h2>Aucun lien officiel</h2>
      <p>
        KStage est un projet de fan. Il n’est ni affilié aux agences ou aux artistes cités, ni
        approuvé ou financé par eux. Les marques appartiennent à leurs propriétaires.
      </p>
      <h2>Changements</h2>
      <p>
        Ces conditions peuvent évoluer. Continuer à utiliser KStage après un changement vaut
        acceptation.
      </p>
    </>
  )
}

function Japanese() {
  return (
    <>
      <p>
        KStageを利用することで、この規約に同意したものとみなされます。同意できない場合は、利用をお控えください。KStageは、ファンのための個人の非営利プロジェクトです。
      </p>
      <h2>アカウント</h2>
      <p>
        ログイン情報の管理と、アカウントで行われた操作については、ご本人の責任となります。他人やブランドになりすますユーザー名は使えません。
      </p>
      <h2>投稿する内容</h2>
      <p>
        コメントやご意見など、送信した内容の責任はご本人にあります。投稿すると、KStageがその内容をサイト内に表示することを許可したことになります。規約に反するもの、または迷惑行為、嫌がらせ、違法、話題と無関係と判断したものは、確認・編集・削除することがあります。
      </p>
      <h2>禁止事項</h2>
      <ul>
        <li>スパム、嫌がらせ、差別的な発言、違法な内容。</li>
        <li>サービスの妨害、過度な負荷をかける行為、リバースエンジニアリング。</li>
        <li>許可のない自動収集や大量アクセス。</li>
      </ul>
      <h2>保証について</h2>
      <p>
        KStageは現状のまま提供され、いかなる保証もありません。日程や詳細は公開情報を集めたもので、抜けや間違いがある場合があります。掲載情報を利用したことによる損害について、責任を負いません。
      </p>
      <h2>公式との関係</h2>
      <p>
        KStageはファンによるプロジェクトです。掲載している事務所やアーティストと提携しておらず、承認や支援も受けていません。商標はそれぞれの権利者に帰属します。
      </p>
      <h2>変更</h2>
      <p>
        この規約は変更されることがあります。変更後もKStageを利用した場合、新しい規約に同意したものとみなされます。
      </p>
    </>
  )
}
