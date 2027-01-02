import { CONTACT_EMAIL } from '@/lib/site'

export const title = 'Privacy Policy'
export const updated = 'January 2027'

export function Text() {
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
          suggestions you submit, the language you chose and your timezone.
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
        <li>
          <strong>YouTube</strong>, <strong>Spotify</strong> and <strong>Apple Music</strong> play
          the videos and releases. Their player only loads when you open one. They then see your
          network address, and may set their own cookies.
        </li>
      </ul>

      <h2>Cookies</h2>
      <p>
        KStage only sets its own cookies: your sign-in session, your timezone, the groups you follow
        without an account, a few display choices such as your language, and a random ID used to
        count visits. None of them are for advertising. YouTube, Spotify and Apple Music only add
        theirs if you open their player.
      </p>

      <h2>Your choices</h2>
      <p>
        You can edit your profile and notification settings at any time. “Delete my account”, at the
        bottom of your settings, erases your account and everything in it right away. For any other
        request about your data, write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about this policy? Reach out at{' '}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </>
  )
}
