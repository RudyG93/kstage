# BACKLOG — ce qui reste à faire

> Seulement ce qui est **ouvert**. Un point terminé se supprime d'ici : ce qui a été fait, et pourquoi, est dans `JOURNAL.md`. Remis à plat le 2026-12-27 (l'ancienne version : `git show e75a939:docs/BACKLOG.md`).

## En janvier

- **Reprise des émissions** (Music Bank le 8, Inkigayo le 10) : la source carrd doit suffire seule. Dans `scrape_log`, `music_shows`, `fallbacks_used` ne doit plus contenir les cinq émissions.
- **KBS et SBS** : leur `robots.txt` refuse les robots, et on les lit encore en secours. À retirer dès que le carrd a tenu deux semaines.
- **Billets de concerts** : nouvelle recherche à la main vers le 12. Le lien suit la date quand elle bouge.
- **Artistes sans page** : recompter ceux qui n'ont ni page Apple (31 au 27/12) ni lien Spotify (158 le 27/12, avant le premier vrai passage du robot).
- **Mesurer** : clics sur « Choisir ses groupes », calendriers ouverts sans compte, abonnés aux notifications (`/admin/stats`).
- **`cheerio`** : mettre à jour dès qu'une version corrige ses dépendances (`npm audit`). Risque faible, seul un robot s'en sert.
- **`calendar-filters.tsx`** : dernier avertissement ESLint (`fetchMonth`), exercice n° 3 du guide.

## À décider (Rudy)

- **Couleur de marque** : garder le violet `#7d7aff`, ou en changer (`--primary` dans `globals.css`, et l'icône).
- **Quitter l'API de Spotify avant le 7 janvier 2027.** Leurs nouvelles règles interdisent de garder leurs données en base et de les relever par robot : c'est ce que font le robot Pages Spotify et 194 images d'artistes. À la place : photos de groupe de Wikimedia Commons (127 trouvées sur 196), image de la chaîne YouTube pour les autres ; pages Spotify données par MusicBrainz (75 % des disques), recherche Spotify sinon. Le lecteur et les liens restent permis.

## Réglages à faire (Rudy, sans urgence)

- **Supabase** : mots de passe de 15 caractères (Authentication → Sign In / Providers → Email), comme sur le site.
- **Cloudinary** : deux clés dans Vercel, pour une copie de la sauvegarde hors de Supabase. Facultatif.
- **KOPIS** : clé gratuite, depuis un ordinateur, sur kopis.or.kr. Les concerts en Corée, avec leurs billetteries ; genre `CCCD`. Source à citer, clé valable un an, retirée après trois mois sans usage.
- **Ticketmaster** : clé gratuite pour les dates et les billets hors d'Asie. Pour le site seulement : leurs règles ne permettent pas de redonner leurs données par une API.
- **Compte de test** : les tests en ligne utilisent un vrai compte. En créer un exprès.
- **GitHub** arrête les tâches planifiées d'un dépôt public après 60 jours sans activité : pousser un commit au moins tous les deux mois.

## Idées gardées

- **Relecture des langues** par des natifs. Et `/ja/…`, `/fr/…` dans les adresses, pour que Google propose une page par langue.
- **Une deuxième source de concerts** : la liste des tournées de Soompi, après lecture de son `robots.txt`.
- **Pauses des émissions** : seul Inkigayo est automatique, les autres se saisissent dans `show_preemptions`.
- **Fiches des membres** : lieu de naissance, taille, nom coréen (Wikidata, licence libre).
- **`cacheComponents`** de Next : des pages servies plus près du visiteur. Gros lot, une page à la fois, en vérifiant que les pages inexistantes répondent toujours 404.
- **Import des artistes suivis sur Spotify** à la première visite.
- **Suivre une émission**, comme on suit un groupe.
- **Le comeback comme une période** : teaser, tracklist, clip, passages, plutôt qu'une date seule.
- **Clés Supabase nouvelle génération** (`sb_publishable_…`, `sb_secret_…`) à la place des anciennes.

## Gelé, en attendant des visiteurs

Commentaires et notes (`COMMUNITY_OPEN` dans `src/lib/features.ts` ; regarder les signalements dans `/admin` avant de rouvrir), classements, listes partagées, bilan de l'année, forum. Un compteur à zéro fait fuir.

**Abonnement payant** : le champ `profiles.tier` existe, rien ne l'utilise. Pistes : rappels réglables, plusieurs calendriers, statistiques, thèmes. Pas de publicité. Avant tout : Vercel et Spotify interdisent l'usage commercial avec les offres actuelles.

## Conformité aux termes d'API

- **Spotify** : pas conforme à partir du 7 janvier 2027, voir « À décider ».
- **YouTube** : la marque est visible avant lecture. Leur règle III.E.4.d limite à 30 jours la garde de « données autorisées » ; on garde titre, date et numéro des clips, relus chaque jour. La règle semble viser les données obtenues avec le compte d'un utilisateur, pas les données publiques. **Pas tranché.**
- **Kpop Wiki** : CC BY-SA 3.0, crédit et lien obligatoires. Fandom refuse le téléchargement de ses images depuis septembre : on respecte.
- **Wikimedia Commons** : auteur et licence affichés sous chaque portrait.
- **Écartés** : dbkpop et kpopping (refusent les robots), kprofiles, TMDB (compte et droits flous), Last.fm (non commercial).
- **Deezer** : sert seulement à compter les fans d'un nouveau groupe avant de l'ajouter. Usage non commercial.
- **KBS, SBS** : voir « En janvier ».
