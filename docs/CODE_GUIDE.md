# Guide du code — s'y retrouver dans KStage

> Pour relire, comprendre et modifier le projet. Le « quoi » produit est dans `PROJECT.md`, les pièges de scraping dans `SCRAPING.md`.

## 1. La règle à retenir

```
src/app  →  src/components  →  src/lib  →  Supabase
(pages)     (interface)        (logique)    (données)
```

Les imports vont **toujours vers la droite**. `lib` ne connaît ni `components` ni `app` : ESLint le refuse. Un fichier dans `lib` se comprend donc sans rien savoir de l'écran.

| Je veux changer…                          | Je vais dans…                                          |
| ----------------------------------------- | ------------------------------------------------------ |
| ce qu'affiche une page                    | `src/app/<route>/page.tsx`                             |
| l'aspect d'un bloc                        | `src/components/<domaine>/`                            |
| une couleur, une police                   | `src/app/globals.css` (tokens)                         |
| une lecture en base                       | `src/lib/<domaine>/queries.ts`                         |
| une écriture (follow, note, compte)       | `src/lib/<domaine>/actions.ts`                         |
| une source de données                     | `src/lib/scrapers/`, puis `src/app/api/cron/`          |
| l'heure d'une tâche planifiée             | `vercel.json`                                          |
| une table, une règle d'accès              | une **nouvelle** migration dans `supabase/migrations/` |
| un contrôle des données (`/admin/robots`) | `src/lib/health/checks/`, puis `remedies.ts`           |

`queries.ts` lit, `actions.ts` écrit, `validation.ts` vérifie les entrées. Cette convention vaut dans tous les domaines.

## 2. Trois parcours à suivre une fois

Ouvre les fichiers dans l'ordre : c'est la façon la plus rapide de comprendre l'ensemble.

**Afficher le calendrier**

1. `app/calendar/page.tsx` — composant serveur : lit le fuseau, les groupes, le mois.
2. `lib/events/calendar-month.ts` — assemble événements, anniversaires et créneaux de shows.
3. `components/calendar/calendar-filters.tsx` — composant client : filtres et changement de mois, sans recharger la page.
4. `components/calendar/calendar-month.tsx` — dessine la grille.

**Suivre un groupe**

1. `components/follow-button.tsx` — le cœur change tout de suite (`useOptimistic`), puis appelle l'action.
2. `lib/follows/actions.ts` — `toggleFollow` tourne sur le serveur. Avec un compte, il écrit dans `user_follows` ; sans compte, dans un cookie (`lib/follows/guest.ts`).
3. La RLS de `user_follows` (dans les migrations) refuse d'écrire pour quelqu'un d'autre, même si le code se trompe.
4. `revalidatePath` demande à Next de recalculer les pages concernées.
5. `lib/follows/queries.ts` — `getFollowedGroupIds` lit le bon endroit. Toutes les pages passent par lui : c'est pour ça que le calendrier personnel marche aussi sans compte. Pour des dates ou des clips, `getFollowedReach` (`lib/follows/soloists.ts`) y ajoute les solistes de ces groupes.

**Récupérer les comebacks**

1. `vercel.json` fait appeler `/api/cron/scrape-comebacks` chaque jour.
2. `app/api/cron/scrape-comebacks/route.ts` vérifie `CRON_SECRET` et enchaîne les sources.
3. `lib/scrapers/kpopofficial.ts` — une fonction **pure** (`parseComebacks`) transforme le HTML en objets : c'est elle qui est testée.
4. `lib/scrapers/comeback-ingest.ts` — associe au bon groupe, évite les doublons, écrit.
5. `scrape_log` garde la trace du passage, lue par `/admin/robots`.

## 3. Quatre clients Supabase, quatre pouvoirs

| Fichier                   | Agit comme                       | Où                             |
| ------------------------- | -------------------------------- | ------------------------------ |
| `lib/supabase/server.ts`  | l'utilisateur connecté           | pages, actions                 |
| `lib/supabase/browser.ts` | l'utilisateur connecté           | composants client (temps réel) |
| `lib/supabase/public.ts`  | un visiteur, sans cookies        | données gardées en cache       |
| `lib/supabase/service.ts` | **tout-puissant**, ignore la RLS | crons, admin — jamais ailleurs |

Dans le doute : `server.ts`.

## 4. Écrire un texte

Le site parle sept langues. Un texte visible s'écrit en anglais, dans `t('…')` :

```tsx
const t = useT() // composant normal, serveur ou navigateur : import depuis '#i18n'
const t = await getT() // composant async, métadonnées, Server Action : '@/lib/i18n/server'

t('Next comeback')
t('More from {name}', { name }) // un trou
t.count(n, '{n} event', '{n} events') // un nombre à accorder
t.rich('We sent a code to {email}.', { email: <b>{email}</b> }) // du JSX dans la phrase
```

Puis ses traductions dans les six fichiers de `src/lib/i18n/` (`fr.ts`, `es.ts`, `pt.ts`, `id.ts`, `ko.ts`, `ja.ts`). En oublier une est une erreur de compilation ; un texte écrit en dur, ou une traduction devenue inutile, fait échouer les tests.

- **Dates** : passer `t.locale` aux fonctions de `src/lib/events/date.ts`.
- **Notifications, e-mails, agenda** : `translatorFor(profile.locale)`, il n'y a pas de navigateur à qui demander.
- **Jamais traduits** : noms de groupes, titres, `/admin`, images de partage.

**Ajouter une langue** (le thaï, par exemple) :

1. `config.ts` : le code dans `LOCALES`, son nom, son réglage `Intl`.
2. `th.ts`, sur le modèle de `ko.ts` : le type `Dictionary` signale tout texte manquant. Le brancher dans `dictionaries.ts` et `provider.tsx`.
3. `ordinal.ts`, et un fichier dans les trois dossiers `_texts/` (about, terms, privacy).
4. Une migration qui élargit la contrainte `account_settings_locale_known`.

Les polices ne couvrent que l'alphabet latin : ailleurs, l'appareil prend la sienne (`--font-cjk` dans `globals.css`). Jamais une police « UI » de Windows : ses kana sont écrasés.

## 5. Un écran qui tient le coup

| Pour…                                       | Utilise                                                                         | Sinon                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| une recherche, un filtre, une liste dépliée | `useKeptState`, à la place de `useState`                                        | tout repart de zéro au bouton retour                                 |
| une liste de plus d'une trentaine de lignes | `useGrowingList`                                                                | chaque ligne pèse, même celles que personne ne voit                  |
| un formulaire                               | `useServerForm(action)`                                                         | React le vide quand le serveur refuse                                |
| une action au clic                          | `reachable(action)(…)`, puis lire `error`                                       | sans réseau, toute la page devient l'écran d'erreur                  |
| une date, un nombre, un pays                | `events/date.ts`, sinon `dateFormat` (`i18n/formats.ts`)                        | un format neuf à chaque fois : le calendrier y passait deux secondes |
| un titre d'onglet, un lien partagé          | `generateMetadata` : titre et description, rien d'autre ; l'image : `shareCard` | la page perd son adresse ou son image chez X et Google               |

Les contrats `fast-screens` et `reachable-actions` le vérifient.

## 6. Avant de pousser

```bash
npm run typecheck && npm run lint && npm run knip && npm run test
```

`knip` signale les fichiers, exports et dépendances que plus rien n'utilise. Une branche par sujet, une PR vers `main`, puis vérifier que la CI est verte.

## 7. Exercices sur le vrai code

Du plus simple au plus formateur. Une branche et une PR chacun ; fais-les **sans** demander la solution d'abord.

1. **Déconnexion locale** (15 min) — `signOut` dans `lib/auth/actions.ts` déconnecte tous les appareils. Trouve dans la doc Supabase l'option `scope` et limite-la à l'appareil courant.
2. **Ajouter un contrôle** (30 min) — dans `lib/health/checks/members.ts`, compte les membres actifs sans date de naissance, puis ajoute la fonction à la liste `CHECKS`.
3. **Changer de mois en glissant** (1 h 30) — sur téléphone, glisser la grille vers la gauche passe au mois suivant. `components/calendar/calendar-month.tsx`, `openMonth`. Piège à trouver : ne pas gêner le défilement vertical.
4. **`FollowButton`** (2 h) — quatre apparences = quatre blocs JSX presque identiques. Ramène-les à un seul rendu piloté par un tableau de styles. Les tests e2e te protègent.
5. **`search/page.tsx`** (2 h) — une fonction de 290 lignes. Sors une section par type de résultat dans `components/search/`.
6. **Retour après connexion, filtres compris** (2 h) — `AuthLink` (`components/auth/auth-link.tsx`) retient la page mais pas ses paramètres : depuis `/calendar?month=2027-01`, on revient sur le mois en cours. Ajoute-les avec `useSearchParams`. Piège à trouver : ce que Next exige autour de ce hook. À lire avant : `lib/auth/next-path.ts`, qui bloque les redirections vers un autre site.

## 8. Dette connue

Fonctions encore trop longues, par ordre d'intérêt : `createFromPayload` (`scrapers/debuts/ingest.ts`), `refreshMemberPhotos` (`images/refresh.ts`), `GET` de `scrape-music-shows`, `scrapeGroup` (`scrapers/youtube.ts`). **Ne pas y toucher avant le 10 janvier 2027** : les scrapers de shows viennent d'être corrigés et doivent d'abord faire leurs preuves à la reprise des émissions.

Trois fonctions `slugify` cohabitent. Celle de `events/slug.ts` est la bonne ; celle de `debuts/ingest.ts` coupe les accents en milieu de mot (Léa → `le-a`, trois fiches), et la changer demande de corriger ces adresses en même temps ; celle de `wikipedia-releases.ts` fabrique une clé déjà en base : **ne pas y toucher**.

La méthode qui a servi pour `health/checks` : garder l'ancienne version à côté, faire tourner les deux sur les mêmes données factices, comparer, puis supprimer l'ancienne.
