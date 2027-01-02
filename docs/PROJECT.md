# PROJECT — ce qu'est KStage

> Le « quoi » et le « pourquoi ». Pour lire le code : `CODE_GUIDE.md`. Pour les règles de travail : `../CLAUDE.md`. Ce qui a été fait, et quand : `JOURNAL.md`.

## 1. L'idée

Un calendrier k-pop **personnel** : on suit ses groupes, le site montre leurs sorties, clips, passages télé, concerts et anniversaires, et prévient au bon moment, dans son fuseau.

**Ce n'est pas une encyclopédie.** Le modèle, c'est un agenda pour fans, pas un wiki.

| Ailleurs                    | Ce qu'on y trouve                         | Ce que KStage fait en plus                 |
| --------------------------- | ----------------------------------------- | ------------------------------------------ |
| kpopcal.com                 | Tournées, sorties, awards, flux iCal      | Pages d'épisode d'émission avec les vidéos |
| kpopcomebacks.com           | Une page par mois, source sur chaque date | Groupes suivis, rappels                    |
| kpopping, dbkpop, kprofiles | Actualité, listes, fiches                 | Un calendrier filtré pour soi              |
| blip (application)          | Suivi d'artistes, contenu en coréen       | Aucune limite de suivi, sept langues       |

_Relevé le 2026-12-23._

**Pour qui** : les fans hors de Corée, surtout sur téléphone. Le site se lit en anglais, français, espagnol, portugais, indonésien, coréen et japonais.

**Principes**

- Utile dès la première visite, sans compte : les groupes choisis tiennent dans un cookie. Le compte sert à les retrouver partout et à recevoir les rappels.
- Tout ce qui peut être automatique l'est. Rudy ne tranche que ce qu'un robot ne sait pas décider (`/admin`).
- Une date incertaine se montre comme telle. Une donnée fausse coûte plus cher qu'une donnée absente.
- **Zéro abonnement** : tout tient dans les offres gratuites (`RISKS.md`).

## 2. La technique

- **Next.js 16** (App Router), **React 19**, **TypeScript** strict, **Tailwind CSS 4**.
- **shadcn/ui sur Base UI** (`@base-ui/react`), pas Radix : on change de balise avec `render={<a />}`, jamais `asChild`.
- **Supabase** : PostgreSQL, comptes, fichiers, règles d'accès (RLS) sur toutes les tables.
- **Vercel** : hébergement et tâches planifiées (`vercel.json`), à Paris comme la base.
- **Notifications** : Web Push, avec un service worker écrit à la main (`public/sw.js`). Sur iPhone, il faut d'abord installer le site sur l'écran d'accueil.
- **Sans réseau** : le même fichier garde l'accueil et le calendrier de l'appli installée. Le reste mène à `public/offline.html`.
- **Tests** : Vitest pour la logique, Playwright pour les parcours, `tests/contracts/` pour les règles que tout le code doit suivre, `knip` pour les fichiers et exports qui ne servent plus.

## 3. Les données

| Domaine       | Tables                                                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Artistes      | `groups` (groupes **et** solistes, `is_solo`), `members`, `sources` (chaînes YouTube et pages lues)                                              |
| Dates         | `events` : `mv`, `release`, `music_show`, `concert`                                                                                              |
| Disques       | `discs` (MusicBrainz), `apple_albums` (Apple Music), `wiki_discs` (pages Spotify notées sur Kpop Wiki)                                           |
| Comebacks     | `release_pages` (titres, morceau principal et vidéos de chaque sortie, d'après Kpop Wiki)                                                        |
| Émissions     | `show_episodes`, `show_preemptions` (épisodes annulés), `lineup_unmatched` (artistes à trier)                                                    |
| Visiteurs     | `profiles` (public), `account_settings` (privé), `user_follows`, `mv_like`, `push_subscriptions`, `user_notification_settings`, `calendar_feeds` |
| Communauté    | `comments`, `comment_votes`, `event_ratings`… cachée pour l'instant (`src/lib/features.ts`)                                                      |
| Suivi interne | `scrape_log` (chaque passage de robot), `error_log`, `product_events`, `debut_candidates`                                                        |

**Lire une date.** Les anniversaires sont calculés à l'affichage, jamais rangés en base. Pour le reste :

- Une sortie `tentative` à **minuit, heure de Corée** = le jour est connu, **pas l'heure**. On n'écrit jamais « 00:00 ».
- Un concert est un **jour**, celui de la ville où il a lieu.
- Tout le reste est un instant précis, affiché dans le fuseau du visiteur.

La règle vit dans `src/lib/events/date.ts` (`isTimeTBA`, `eventDayKey`).

**Visibilité.** Un artiste sans image n'est pas publié, ni ses dates. `events.hidden` masque une erreur sans la supprimer. `groups.discreet` retire un artiste des listes, mais sa page reste trouvable.

**L'API publique** ([kstage-api](https://github.com/RudyG93/kstage-api)) lit cette base, jamais les tables : le schéma `api` (migration 0108) contient ses vues, et l'utilisateur `kstage_api` ne voit qu'elles, en lecture seule. Deux conséquences ici :

- **PostgreSQL refuse de supprimer ou de changer le type d'une colonne lue par une vue.** Changer d'abord `db/02-api.sql` dans `kstage-api`, puis le reporter ici dans une migration.
- **Une nouvelle source de dates ne sort pas de l'API toute seule.** Il faut l'ajouter à la vue `api.sources`.

## 4. Les robots

Ils tournent chaque jour, à l'heure de `vercel.json`. `/admin/robots` dit lesquels vont bien et permet de les relancer.

| Robot                                 | Source                                                                                             |
| ------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Clips, clips manquants, chaînes       | YouTube Data API                                                                                   |
| Sorties et concerts, nouveaux groupes | kpopofficial.com, Kpop Wiki (CC BY-SA, crédit obligatoire), Wikipedia, KOPIS (mention obligatoire) |
| Liens d'écoute, discographies         | Apple Music, MusicBrainz, Kpop Wiki                                                                |
| Programmes et épisodes des émissions  | liveshowupdates (carrd), grille de MBC, sites des diffuseurs, leurs chaînes YouTube, Wikipedia     |
| Images                                | YouTube, Kpop Wiki, Wikimedia Commons                                                              |
| Sauvegarde, notifications             | —                                                                                                  |

Règles communes : une ou deux lectures par jour, `robots.txt` respecté, tout est vérifié avant d'entrer en base, et chaque passage laisse une ligne dans `scrape_log`. Les pièges déjà rencontrés sont dans `SCRAPING.md` : **à lire avant de toucher un robot**.

## 5. État actuel

**Au 2027-01-02** : 749 artistes et 100 sous-unités, 2 400 personnes, 6 750 clips, 440 concerts à venir. Repris le 23 décembre après quatre mois de pause. Le site tourne seul ; la suite est dans `BACKLOG.md`.

**Pages** : `/` (accueil), `/calendar`, `/comebacks/[mois]`, `/comeback/[sortie]`, `/concerts`, `/mvs`, `/mv/[clip]`, `/shows`, `/show/[émission]/[jour]`, `/groups`, `/groups/[groupe]`, `/artists/[artiste]`, `/search`, `/account`, `/u/[pseudo]`, `/admin`.

**Pas encore** : un nom de domaine (décidé, pas pressé), la recherche de visiteurs (après le domaine).

## 6. Plus tard

- **Une API publique en lecture**, dans son propre dépôt : [kstage-api](https://github.com/RudyG93/kstage-api). Le site n'en dépendra pas.
- **La communauté** : noter et commenter chaque clip. Le code existe ; il attend des visiteurs, parce qu'une discussion vide fait fuir. Pas de forum avant une vraie audience.
- **Un abonnement** : seulement si l'audience vient. Il faudrait d'abord revoir Vercel, dont l'offre actuelle interdit l'usage commercial.
