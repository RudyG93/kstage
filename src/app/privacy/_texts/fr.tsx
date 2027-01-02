import { CONTACT_EMAIL } from '@/lib/site'

export const title = 'Politique de confidentialité'
export const updated = 'janvier 2027'

export function Text() {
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
          j’aime », les suggestions que tu envoies, la langue choisie et ton fuseau horaire.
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
        <li>
          <strong>YouTube</strong>, <strong>Spotify</strong> et <strong>Apple Music</strong> jouent
          les clips et les disques. Leur lecteur ne se charge que si tu en ouvres un. Ils voient
          alors ton adresse réseau et peuvent déposer leurs propres cookies.
        </li>
      </ul>
      <h2>Cookies</h2>
      <p>
        KStage ne dépose que ses propres cookies : ta session, ton fuseau horaire, les groupes
        suivis sans compte, quelques choix d’affichage comme la langue, et un identifiant aléatoire
        qui sert à compter les visites. Aucun ne sert à la publicité. YouTube, Spotify et Apple
        Music n’ajoutent les leurs que si tu ouvres leur lecteur.
      </p>
      <h2>Tes choix</h2>
      <p>
        Tu peux modifier ton profil et tes notifications à tout moment. « Supprimer mon compte », en
        bas de tes réglages, efface tout de suite ton compte et ce qu’il contient. Pour toute autre
        demande sur tes données, écris à <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
      <h2>Contact</h2>
      <p>
        Une question sur cette page ? Écris à{' '}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </>
  )
}
