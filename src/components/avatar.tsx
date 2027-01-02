import Image from 'next/image'
import { faceCrop, isOwnStorageUrl, thumbnail } from '@/lib/images/cloudinary'

function getInitials(source: string): string {
  const base = source.includes('@') ? (source.split('@')[0] ?? '') : source
  return base.slice(0, 2).toUpperCase() || '?'
}

export function Avatar({
  email,
  username,
  avatarUrl,
  size = 32,
}: {
  email?: string
  username?: string
  avatarUrl?: string | null
  size?: number
}) {
  if (avatarUrl) {
    // Hosts externes (kprofiles, Deezer, up.kpop.re…) bloquent parfois le
    // hotlinking → proxy Cloudinary + centrage visage. Les avatars USERS
    // (Supabase Storage, bucket avatars) restent bruts (déjà servis
    // correctement) — mais les photos MEMBRES self-hostées (bucket
    // member-photos, 98 % du roster) doivent être recadrées aussi :
    // servies brutes, le picker bias chargeait 60+ photos pleine résolution
    // (retour Rudy 2026-07-17, listes lentes).
    // `isOwnStorageUrl` compare l'ORIGINE, pas une sous-chaîne : un
    // `avatar_url` posé à `https://attaquant.example/storage/v1/object/x.png`
    // passait l'ancien test et était servi BRUT au navigateur de chaque
    // lecteur — soit une récolte d'IP par l'auteur d'un commentaire.
    const src =
      isOwnStorageUrl(avatarUrl) && !avatarUrl.includes('/member-photos/')
        ? avatarUrl
        : size <= 48
          ? thumbnail(avatarUrl)
          : faceCrop(avatarUrl, size * 2, size * 2)
    return (
      <Image
        src={src}
        alt=""
        width={size}
        height={size}
        // `unoptimized` : les photos membres viennent de hosts externes
        // hétérogènes (up.kpop.re, ygfamily.com, …) non whitelistés dans
        // next.config → l'optimiseur Next renvoie 400 et l'avatar casse (bug
        // bias). À taille avatar (≤112px) le gain d'optimisation est nul.
        // Même choix que MemberCard.
        unoptimized
        // `max-w-none` est requis : Tailwind Preflight applique `max-width: 100%`
        // à toute <img>. Quand l'avatar est un flex-item (header) dont la largeur
        // dépend de son contenu, ce `max-width: 100%` se résout contre une largeur
        // parente de 0 et écrase la largeur fixe → avatar invisible (largeur 0).
        className="max-w-none shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    )
  }

  return (
    <div
      className="bg-hover text-muted-foreground flex shrink-0 items-center justify-center rounded-full font-semibold"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      aria-hidden
    >
      {getInitials(username || email || '?')}
    </div>
  )
}
