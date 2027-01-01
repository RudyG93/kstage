import { CONTACT_EMAIL } from '@/lib/site'

export const title = 'プライバシーポリシー'
export const updated = '2027年1月'

export function Text() {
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
          ：フォローしているグループ、コメント、評価、いいね、送信したご意見、選んだ言語、タイムゾーン。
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
        <li>
          <strong>YouTube</strong>、<strong>Spotify</strong>、<strong>Apple Music</strong>
          ：MVや作品を再生します。プレーヤーは、開いたときにだけ読み込まれます。その際、ネットワークアドレスが伝わり、各サービスのCookieが保存されることがあります。
        </li>
      </ul>
      <h2>Cookie</h2>
      <p>
        KStageが使うのは自サイトのCookieだけです。ログイン状態、タイムゾーン、アカウントなしでフォローしたグループ、言語などの表示設定、訪問数を数えるためのランダムなID。広告用のCookieはありません。YouTube、Spotify、Apple
        MusicのCookieは、プレーヤーを開いたときだけ追加されます。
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
