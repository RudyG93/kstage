# BACKLOG — ce qui reste à faire

> Seulement ce qui est **ouvert**. Un point terminé se supprime d'ici : ce qui a été fait, et pourquoi, est dans `JOURNAL.md`. Remis à plat le 2026-12-27 (l'ancienne version : `git show e75a939:docs/BACKLOG.md`).

## En janvier

- **Reprise des émissions** (Music Bank le 8, Inkigayo le 10) : la source carrd doit suffire seule. Dans `scrape_log`, `music_shows`, `fallbacks_used` ne doit plus contenir les cinq émissions.
- **KBS et SBS** : leur `robots.txt` refuse les robots, et on les lit encore en secours. À retirer dès que le carrd a tenu deux semaines.
- **Billets de concerts** : nouvelle recherche à la main vers le 12, pour les ventes qui auront ouvert (XLOV à Melbourne ce jour-là). Environ 60 dates sur 440 sans lien, presque toutes pas encore en vente. FLARE U à Singapour, le 23 : la page de la billetterie est morte.
- **Artistes sans page** : recompter ceux qui n'ont ni page Apple (31 au 27/12) ni lien Spotify, une fois tous relus chez MusicBrainz.
- **Mesurer** : clics sur « Choisir ses groupes », calendriers ouverts sans compte, abonnés aux notifications (`/admin/stats`).

## À décider (Rudy)

- **Couleur de marque** : garder le violet `#7d7aff`, ou en changer (`--primary` dans `globals.css`, et l'icône).

## Réglages à faire (Rudy, sans urgence)

- **Supabase** : mots de passe de 15 caractères (Authentication → Sign In / Providers → Email), comme sur le site.
- **Cloudinary** : deux clés dans Vercel, pour une copie de la sauvegarde hors de Supabase. Facultatif.
- **Ticketmaster** : clé gratuite pour les dates et les billets hors d'Asie. Pour le site seulement : leurs règles ne permettent pas de redonner leurs données par une API.
- **Compte de test** : les tests en ligne utilisent un vrai compte. En créer un exprès. Le compte actuel suit 133 groupes, laissés par les tests jusqu'au 2 janvier : à vider à ce moment-là.
- **GitHub** arrête les tâches planifiées d'un dépôt public après 60 jours sans activité : pousser un commit au moins tous les deux mois.

## Idées gardées

- **Relecture des langues** par des natifs. Et `/ja/…`, `/fr/…` dans les adresses, pour que Google propose une page par langue.
- **Fiches des membres** : lieu de naissance et taille. Kpop Wiki les donne pour environ 1 450 et 1 325 membres, sur la page que le robot lit déjà. Il faut deux colonnes, donc une migration.
- **`cacheComponents`** de Next : des pages servies plus près du visiteur. Gros lot, une page à la fois, en vérifiant que les pages inexistantes répondent toujours 404.
- **Suivre une émission**, comme on suit un groupe.
- **Encore absents** : les groupes presque oubliés (MADTOWN, SNUPER, IMFACT, HALO, 100%, D-CRUNCH, TRCNG…), à ajouter si on les demande. Même recette que le 2 janvier (`JOURNAL.md`).
- **Festivals** : « Show! Music Core in JAPAN » (13 et 14 mars, Belluna Dome) réunit vingt artistes, et aucune page ne le montre en entier.
- **Autres sources de concerts** : la liste annuelle de Soompi, lue à la main le 2 janvier, et kpop-concert.jp. Lire d'abord leur `robots.txt` et leurs conditions.
- **Les limites gratuites**, que seuls les tableaux de bord montrent. Supabase (5 Go depuis la base, 5 depuis son cache, 1 Go de journaux) : compteur remis à zéro le 8 janvier, à relire vers le 12. Au 1er février, un dépassement fermerait le site. Cloudinary : 14 crédits sur 25 le 2 janvier, sur trente jours glissants. Vercel : quatre heures de calcul, jamais regardées.
- **« Pas celle-ci »** : un bouton pour écarter une vignette de clip, au lieu de la liste `NOT_THEM` dans le code.

## Gelé, en attendant des visiteurs

Commentaires et notes (`COMMUNITY_OPEN` dans `src/lib/features.ts` ; regarder les signalements dans `/admin` avant de rouvrir), classements, listes partagées, bilan de l'année, forum. Un compteur à zéro fait fuir.

**Abonnement payant** : la formule d'un compte irait dans `account_settings`, jamais dans `profiles`, qui est public. Pistes : rappels réglables, plusieurs calendriers, statistiques, thèmes. Pas de publicité. Avant tout : Vercel interdit l'usage commercial avec l'offre actuelle.

## Conformité aux termes d'API

- **Spotify** : des liens et son lecteur intégré. Aucune donnée gardée, aucun appel à son API (contrat `spotify-links-only`).
- **YouTube** : la marque est visible avant lecture. Leur règle III.E.4.d limite à 30 jours la garde de « données autorisées » ; on garde titre, date et numéro des clips, relus chaque jour. La règle semble viser les données obtenues avec le compte d'un utilisateur, pas les données publiques. **Pas tranché.**
- **Kpop Wiki** : CC BY-SA 3.0, crédit et lien obligatoires. Fandom refuse le téléchargement de ses images depuis septembre : on respecte.
- **Wikimedia Commons** : auteur et licence affichés sous chaque portrait.
- **Écartés** : dbkpop et kpopping (refusent les robots), kprofiles, TMDB (compte et droits flous), Last.fm (non commercial).
- **Deezer** : sert seulement à compter les fans d'un nouveau groupe avant de l'ajouter. Usage non commercial.
- **KBS, SBS** : voir « En janvier ».
