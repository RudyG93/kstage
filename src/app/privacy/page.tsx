import { LegalPage } from '@/components/layout/legal-page'
import { getLocale } from '@/lib/i18n/server'
import { CONTACT_EMAIL } from '@/lib/site'

const TITLES = {
  en: 'Privacy Policy',
  fr: 'Politique de confidentialité',
  ja: 'プライバシーポリシー',
}
const UPDATED = { en: 'December 2026', fr: 'décembre 2026', ja: '2026年12月' }
const TEXTS = { en: English, fr: French, ja: Japanese }

export async function generateMetadata() {
  return { title: TITLES[await getLocale()] }
}

export default async function PrivacyPage() {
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
        This policy explains what data KStage collects and how it is used. We aim to collect as
        little as possible to run the service.
      </p>

      <h2>Data we collect</h2>
      <ul>
        <li>
          <strong>Account</strong>: email address, username, and (optionally) a profile picture.
        </li>
        <li>
          <strong>Sign-in with Google, Discord or X</strong>: if you choose one of these, we receive
          your email address and the basic profile that service shares (name, picture, account ID).
          We use it only to sign you in — your name and picture are never shown on KStage. We never
          get your password, and never access anything else in that account.
        </li>
        <li>
          <strong>Activity</strong>: the groups you follow, your comments, ratings, and likes, any
          suggestions you submit, and the language you chose.
        </li>
        <li>
          <strong>Feedback without an account</strong>: your message, and for 24 hours a scrambled
          fingerprint of your network address. It only limits spam, and cannot be traced back to
          you.
        </li>
      </ul>

      <h2>How we use it</h2>
      <p>
        Your data is used only to provide the service — authenticate you, show your follows and
        activity, send the notifications you opt into, and display your public profile (username,
        avatar, comments). We do not sell your data or share it for advertising.
      </p>

      <h2>Hosting &amp; processors</h2>
      <ul>
        <li>
          <strong>Supabase</strong> hosts our database and authentication.
        </li>
        <li>
          <strong>Vercel</strong> hosts the app and provides anonymous, privacy-friendly analytics
          (no cookies, no personal identifiers).
        </li>
        <li>
          <strong>Have I Been Pwned</strong> tells us whether a new password already leaked
          somewhere. It only receives the first five characters of a scrambled fingerprint — never
          your password, email or username.
        </li>
      </ul>

      <h2>Cookies</h2>
      <p>
        KStage only sets its own cookies: your sign-in session, your timezone, the groups you follow
        without an account, a few display choices such as your language, and a random ID used to
        count visits. None of them are for advertising, and none come from third parties.
      </p>

      <h2>Your choices</h2>
      <p>
        You can edit your profile and notification settings at any time. To delete your account or
        request removal of your data, contact us at{' '}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about this policy? Reach out at{' '}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </>
  )
}

function French() {
  return (
    <>
      <p>
        Cette page explique quelles données KStage collecte et à quoi elles servent. L’idée est d’en
        collecter le moins possible.
      </p>
      <h2>Les données collectées</h2>
      <ul>
        <li>
          <strong>Compte</strong> : adresse e-mail, pseudo et, si tu veux, une photo de profil.
        </li>
        <li>
          <strong>Connexion avec Google, Discord ou X</strong> : si tu choisis l’un d’eux, nous
          recevons ton adresse e-mail et le profil de base que ce service partage (nom, photo,
          identifiant). Ils servent seulement à te connecter : ton nom et ta photo n’apparaissent
          jamais sur KStage. Nous ne recevons jamais ton mot de passe et n’accédons à rien d’autre
          dans ce compte.
        </li>
        <li>
          <strong>Activité</strong> : les groupes que tu suis, tes commentaires, tes notes, tes «
          j’aime », les suggestions que tu envoies et la langue choisie.
        </li>
        <li>
          <strong>Avis envoyé sans compte</strong> : ton message et, pendant 24 heures, une
          empreinte brouillée de ton adresse réseau. Elle sert seulement à limiter le spam et ne
          permet pas de remonter jusqu’à toi.
        </li>
      </ul>
      <h2>À quoi elles servent</h2>
      <p>
        Seulement à faire marcher le service : te connecter, afficher ton activité et tes groupes,
        envoyer les notifications que tu as activées et montrer ton profil public (pseudo, photo,
        commentaires). Tes données ne sont ni vendues, ni partagées à des fins publicitaires.
      </p>
      <h2>Hébergement et prestataires</h2>
      <ul>
        <li>
          <strong>Supabase</strong> héberge la base de données et la connexion.
        </li>
        <li>
          <strong>Vercel</strong> héberge le site et fournit des statistiques anonymes, sans cookie
          ni identifiant personnel.
        </li>
        <li>
          <strong>Have I Been Pwned</strong> indique si un nouveau mot de passe a déjà fuité quelque
          part. Ce service ne reçoit que les cinq premiers caractères d’une empreinte brouillée,
          jamais ton mot de passe, ton e-mail ou ton pseudo.
        </li>
      </ul>
      <h2>Cookies</h2>
      <p>
        KStage ne dépose que ses propres cookies : ta session, ton fuseau horaire, les groupes
        suivis sans compte, quelques choix d’affichage comme la langue, et un identifiant aléatoire
        qui sert à compter les visites. Aucun ne sert à la publicité, aucun ne vient d’un tiers.
      </p>
      <h2>Tes choix</h2>
      <p>
        Tu peux modifier ton profil et tes notifications à tout moment. Pour supprimer ton compte ou
        faire retirer tes données, écris à <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
      <h2>Contact</h2>
      <p>
        Une question sur cette page ? Écris à{' '}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </>
  )
}

function Japanese() {
  return (
    <>
      <p>
        KStageが集めるデータと、その使い道を説明します。サービスの運営に必要な、最小限のデータだけを集めます。
      </p>
      <h2>集めるデータ</h2>
      <ul>
        <li>
          <strong>アカウント</strong>：メールアドレス、ユーザー名、（任意で）プロフィール写真。
        </li>
        <li>
          <strong>Google、Discord、Xでのログイン</strong>
          ：いずれかを選んだ場合、メールアドレスと、そのサービスが共有する基本プロフィール（名前、写真、アカウントID）を受け取ります。使うのはログインのためだけで、名前や写真がKStageに表示されることはありません。パスワードを受け取ることも、そのアカウントのほかの情報を見ることもありません。
        </li>
        <li>
          <strong>利用の記録</strong>
          ：フォローしているグループ、コメント、評価、いいね、送信したご意見、選んだ言語。
        </li>
        <li>
          <strong>アカウントなしで送ったご意見</strong>
          ：メッセージの内容と、24時間だけ、ネットワークアドレスを変換した値。迷惑行為を防ぐためだけに使い、そこから本人を特定することはできません。
        </li>
      </ul>
      <h2>使い道</h2>
      <p>
        サービスの提供だけに使います。ログイン、フォローや利用記録の表示、オンにした通知の送信、公開プロフィール（ユーザー名、写真、コメント）の表示です。データを販売したり、広告のために共有したりすることはありません。
      </p>
      <h2>利用しているサービス</h2>
      <ul>
        <li>
          <strong>Supabase</strong>：データベースとログイン。
        </li>
        <li>
          <strong>Vercel</strong>
          ：サイトの公開と、匿名のアクセス統計（Cookieや個人を特定する情報は使いません）。
        </li>
        <li>
          <strong>Have I Been Pwned</strong>
          ：新しいパスワードが過去に流出していないかを確認します。送るのは変換後の値の最初の5文字だけで、パスワード、メールアドレス、ユーザー名は送りません。
        </li>
      </ul>
      <h2>Cookie</h2>
      <p>
        KStageが使うのは自サイトのCookieだけです。ログイン状態、タイムゾーン、アカウントなしでフォローしたグループ、言語などの表示設定、訪問数を数えるためのランダムなID。広告用や第三者のCookieはありません。
      </p>
      <h2>できること</h2>
      <p>
        プロフィールと通知の設定はいつでも変更できます。アカウントの削除やデータの消去を希望する場合は、
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>までご連絡ください。
      </p>
      <h2>お問い合わせ</h2>
      <p>
        ご質問は<a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>までお願いします。
      </p>
    </>
  )
}
