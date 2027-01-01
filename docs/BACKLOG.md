# BACKLOG — ce qui reste à faire

> Seulement ce qui est **ouvert**. Un point terminé se supprime d'ici : ce qui a été fait, et pourquoi, est dans `JOURNAL.md`. Remis à plat le 2026-12-27 (l'ancienne version : `git show e75a939:docs/BACKLOG.md`).

## En janvier

- **Reprise des émissions** (Music Bank le 8, Inkigayo le 10) : la source carrd doit suffire seule. Dans `scrape_log`, `music_shows`, `fallbacks_used` ne doit plus contenir les cinq émissions.
- **KBS et SBS** : leur `robots.txt` refuse les robots, et on les lit encore en secours. À retirer dès que le carrd a tenu deux semaines.
- **Billets de concerts** : nouvelle recherche à la main vers le 12, pour les ventes qui auront ouvert (XLOV à Melbourne ce jour-là). 62 dates sur 366 sans lien au 1er janvier, presque toutes pas encore en vente. FLARE U à Singapour, le 23 : la page de la billetterie est morte.
- **Artistes sans page** : recompter ceux qui n'ont ni page Apple (31 au 27/12) ni lien Spotify, une fois tous relus chez MusicBrainz.
- **Mesurer** : clics sur « Choisir ses groupes », calendriers ouverts sans compte, abonnés aux notifications (`/admin/stats`).
- **Lectures ratées** : `comeback-ingest.ts`, `youtube.ts` et `aired-lineups.ts` ignorent l'erreur quand la lecture de l'existant échoue, et continuent comme si la base était vide. La clé unique évite les doublons, mais le passage devrait s'arrêter.
- **`cheerio`** : mettre à jour dès qu'une version corrige ses dépendances (`npm audit`). Risque faible, seul un robot s'en sert.
- **`calendar-filters.tsx`** : dernier avertissement ESLint (`fetchMonth`), exercice n° 3 du guide.

## À décider (Rudy)

- **Couleur de marque** : garder le violet `#7d7aff`, ou en changer (`--primary` dans `globals.css`, et l'icône).

## Réglages à faire (Rudy, sans urgence)

- **Supabase** : mots de passe de 15 caractères (Authentication → Sign In / Providers → Email), comme sur le site.
- **Cloudinary** : deux clés dans Vercel, pour une copie de la sauvegarde hors de Supabase. Facultatif.
- **Ticketmaster** : clé gratuite pour les dates et les billets hors d'Asie. Pour le site seulement : leurs règles ne permettent pas de redonner leurs données par une API.
- **Compte de test** : les tests en ligne utilisent un vrai compte. En créer un exprès.
- **GitHub** arrête les tâches planifiées d'un dépôt public après 60 jours sans activité : pousser un commit au moins tous les deux mois.

## Idées gardées

- **Relecture des langues** par des natifs. Et `/ja/…`, `/fr/…` dans les adresses, pour que Google propose une page par langue.
- **Fiches des membres** : lieu de naissance, taille, nom coréen (Wikidata, licence libre).
- **`cacheComponents`** de Next : des pages servies plus près du visiteur. Gros lot, une page à la fois, en vérifiant que les pages inexistantes répondent toujours 404.
- **Suivre une émission**, comme on suit un groupe.
- **Des noms connus encore absents**, vus dans les classements ou en tournée : Super Junior, NiziU, 2PM, TVXQ, GOT7, WINNER. BIGBANG et I.O.I ont été ajoutés le 1er janvier : pour les suivants, même recette (`JOURNAL.md`).
- **Plus de pages comeback** : seules les sorties annoncées par nos sources en ont une, 316 pour 2026. Kpop Wiki en connaît davantage pour nos artistes ; les ajouter remplirait aussi les mois passés de `/comebacks`.
- **Dates des clips remis en ligne** : un clip prend le jour de sa mise en ligne. Stone Music a remis les siens en 2018, YG les plus vieux en 2009 : « Dream Girls » d'I.O.I, de 2016, serait de juin 2018. Corrigé à la main pour BIGBANG et I.O.I. Le wiki donne la date du disque, mais une réédition y a aussi la sienne (« Monster ») : pas de règle simple.
- **Clips en solo** : un clip de Wendy rangé chez Red Velvet n'affiche que « Red Velvet » dans `/mvs`. Les sorties, elles, nomment déjà le membre (`artistOf`).
- **« Pas celle-ci »** : un bouton pour écarter une vignette de clip, au lieu de la liste `NOT_THEM` dans le code.
- **Clés Supabase nouvelle génération** (`sb_publishable_…`, `sb_secret_…`) à la place des anciennes.

## Gelé, en attendant des visiteurs

Commentaires et notes (`COMMUNITY_OPEN` dans `src/lib/features.ts` ; regarder les signalements dans `/admin` avant de rouvrir), classements, listes partagées, bilan de l'année, forum. Un compteur à zéro fait fuir.

**Abonnement payant** : le champ `profiles.tier` existe, rien ne l'utilise. Pistes : rappels réglables, plusieurs calendriers, statistiques, thèmes. Pas de publicité. Avant tout : Vercel interdit l'usage commercial avec l'offre actuelle.

## Conformité aux termes d'API

- **Spotify** : des liens et son lecteur intégré. Aucune donnée gardée, aucun appel à son API (contrat `spotify-links-only`).
- **YouTube** : la marque est visible avant lecture. Leur règle III.E.4.d limite à 30 jours la garde de « données autorisées » ; on garde titre, date et numéro des clips, relus chaque jour. La règle semble viser les données obtenues avec le compte d'un utilisateur, pas les données publiques. **Pas tranché.**
- **Kpop Wiki** : CC BY-SA 3.0, crédit et lien obligatoires. Fandom refuse le téléchargement de ses images depuis septembre : on respecte.
- **Wikimedia Commons** : auteur et licence affichés sous chaque portrait.
- **Écartés** : dbkpop et kpopping (refusent les robots), kprofiles, TMDB (compte et droits flous), Last.fm (non commercial).
- **Deezer** : sert seulement à compter les fans d'un nouveau groupe avant de l'ajouter. Usage non commercial.
- **KBS, SBS** : voir « En janvier ».
