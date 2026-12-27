# CLAUDE.md — KStage

> Règles de comportement **spécifiques à KStage**. Les 4 principes universels (Think Before Coding, Simplicity First, Surgical Changes, Goal-Driven Execution) sont fournis par le `CLAUDE.md` parent du dossier au-dessus — **non répétés ici** pour éviter le doublon.
>
> - **Contexte produit & technique** (idée, données, robots, état actuel) → `docs/PROJECT.md`
> - **S'y retrouver dans le code** → `docs/CODE_GUIDE.md`
> - **Scraping (architecture, pièges traversés, diagnostics)** → `docs/SCRAPING.md`
> - **Spécifique Next.js 16** (breaking changes) → `AGENTS.md`

---

## Langue & communication

- Conversation en **français**, **tutoiement**.
- Réponses **concises**, paragraphes courts. Pas de filler, pas de récap de ce qui vient d'être fait.
- **Contredire quand l'user se trompe** plutôt que valider par défaut. La profondeur est bienvenue, le volume non.
- **Code et identifiants en anglais** (standard du fandom k-pop international). Commentaires de code en EN ou FR mais cohérents.

---

## Méthodologie de recherche (à appliquer à chaque demande)

Pour **chaque** tâche, avant d'implémenter ou de proposer une solution :

1. **Analyser profondément** — ne pas se contenter du premier WebSearch superficiel. Croiser les sources : oembed YouTube, Jina reader (`r.jina.ai`), fetch direct, API officielle quand dispo, MCP Supabase / Playwright pour vérifier l'état réel en prod.
2. **Prendre le temps** — pas d'optimisation prématurée vers une réponse rapide quand la réponse correcte demande de l'investigation.
3. **Utiliser plusieurs outils en concertation** — sous-agents (`Explore`, specialists `ecc:typescript-reviewer` / `ecc:a11y-architect` / `ecc:database-reviewer`) en parallèle quand les sujets sont indépendants ; chacun sa tâche bien cadrée dans son prompt.
4. **Poser des questions** dès qu'un doute ou un choix architectural se présente — `AskUserQuestion` avec options concrètes (Recommended marquée, descriptions explicitant les tradeoffs) plutôt qu'hypothèses cachées.
5. **Synthétiser** — restituer un résultat consolidé, pas un dump brut de chaque outil.
6. **Vérifier avant de claim** — MCP Supabase / Playwright / curl pour confirmer que ça marche en prod, pas juste « tests verts ».

Cf. mémoire `feedback-deep-research-methodology` (persistant cross-session). Pour les pièges scraping spécifiques déjà traversés, lire `docs/SCRAPING.md §3` AVANT de toucher au code.

---

## Pre-/clear ritual

Avant chaque `/clear` ou reset de contexte demandé par Rudy, exécuter en plan mode :

1. **Identifier les leçons** apprises au cours de la session (techniques + méthodologiques + erreurs commises).
2. **Capturer dans memory** chaque leçon comme un fichier `feedback_*.md` ou `reference_*.md` séparé (Why + How to apply pour les feedback ; étapes reproductibles pour les reference).
3. **Mettre à jour les markdowns** concernés selon pertinence : `CLAUDE.md` (règles), `docs/SCRAPING.md` (pièges scraper §3 + discovery §4), `docs/PROJECT.md` (état projet).
4. **Session log court** : `session_log_<date>_<topic>.md` listant PRs livrés / restants / état prod. Permet à la session suivante de reprendre vite.
5. **Update `MEMORY.md` index** : ligne par nouvelle memory.
6. **Confirmer à Rudy** ce qui a été capturé avant qu'il fasse le `/clear`.

Validation : voir `feedback-pre-clear-ritual`, `feedback-real-data-over-fixtures`, `feedback-pr-superseding-awareness`, `reference-yt-channel-discovery` pour les leçons capturées au 2026-05-28.

---

## Conventions Next.js 16 / React 19

- **Server Components par défaut** — `'use client'` uniquement pour l'interactivité.
- **Server Actions** pour les mutations (form actions) ; pas d'API route quand une action suffit.
- **shadcn sur Base UI, pas Radix** : `render={<Element />}` pour changer de balise, jamais `asChild`.
- **`next/image` + `next/font`** systématiquement.
- **Auth via cookies SSR** (clients dans `src/lib/supabase/`), jamais `localStorage`.
- **TypeScript strict** — pas de `any` (sauf cas marginal explicitement commenté).
- API Next inconnue ou suspecte → lire `node_modules/next/dist/docs/` **avant** d'écrire (voir `AGENTS.md`).

---

## Sécurité

- **RLS sur 100 % des tables** à données users. Les policies sont écrites dans la **même migration** que la table — jamais une table user sans RLS, même temporairement.
- **Données externes = non fiables.** Tout HTML scrapé et toute réponse d'API tierce est validée/normalisée **avant** insertion en DB. Idempotence via clé `unique` (pas de doublons au re-scrape).
- **Secrets jamais commités** (`.env.local` git-ignored). La `service_role` key est **server-only** — jamais préfixée `NEXT_PUBLIC_*`.
- **`CRON_SECRET`** requis sur toutes les routes scraping/notif. **Rate-limit** sur les routes POST publiques (suggestions, push subscribe).
- Scraping : **respect de `robots.txt`**, 1-2× par jour maximum.

---

## Tests (pragmatique)

- **Vitest** sur la logique métier : parsing de scraping, timezone, idempotence.
- **Playwright** sur les golden paths : auth, follow, calendrier.
- **Pas** de test sur composant UI trivial. **Pas** de TDD imposé.
- **E2E : `exact: true` sur les paires de labels toggle** (Follow/Unfollow…) — `getByRole` matche par sous-chaîne par défaut. Avant de push un changement de spec : reproduire le mode CI en local (`CI=1` = build prod servi par `next start`) — vert en dev ne prouve pas le mode prod.

---

## Avant de dire que c'est fini (demande de Rudy, 2026-12-27)

Des tests verts et un écran qui a l'air bon ne prouvent rien. **Rudy ne doit jamais être le premier à regarder.** Avant de livrer, et de nouveau en ligne une fois les données arrivées :

1. **Tout, pas un exemple.** Faire tourner le vrai code sur toutes les vraies données, sans rien écrire en base, et compter : les vides, les doublons, les titres bizarres, les homonymes, les dates impossibles.
2. **Ouvrir ce qu'on affiche.** Chaque sorte de lien, comme un visiteur au Japon et en France : la page existe, et c'est **la bonne**.
3. **Comparer à ce qu'on sait déjà.** Un artiste très connu, sa liste entière, contre sa vraie discographie.
4. **Chaque défaut trouvé suit la règle du dessous** : cause, ailleurs aussi, garde-fou.
5. **Dire à Rudy ce qui a été contrôlé, et ce qui ne l'a pas été.**

Exemple : la discographie, livrée le matin avec 5 674 tests verts. Rudy a trouvé des pages mortes. Le contrôle complet, fait ensuite : 136 artistes sans page, 5 pages d'un autre artiste, une cinquantaine de disques en double, « XOXO (Repackage) » qui aurait ouvert « XOXO ».

---

## Corriger une erreur (demande de Rudy, 2026-12-24)

Réparer ne suffit pas : une erreur doit être **comprise**, puis **empêchée de revenir**.

1. **La cause, pas le symptôme.** Remonter à la ligne et au commit qui l'ont introduite (`git log -L`). « Je l'ai corrigé » sans « voilà pourquoi c'est arrivé » n'est pas fini.
2. **Ailleurs aussi.** Chercher les autres endroits qui ont la même cause.
3. **Un garde-fou qui échoue sans la correction** — le vérifier en l'enlevant :
   - une erreur de code → un test qui part des données et lit **ce que l'écran affiche**, pas seulement une fonction au milieu ;
   - une donnée fausse → un contrôle quotidien dans `src/lib/health/checks/`, visible dans `/admin/robots` ;
   - une règle que tout le code doit suivre → un contrat dans `tests/contracts/`.
4. **Le dire à Rudy et au journal**, en une phrase chacun : la cause, le garde-fou.

Exemple : « Jennie — 31 » affichait « 31 ». Corrigé une première fois avec un test sur la fonction qui écrit le titre ; l'écran, lui, retirait toujours le nom. Le contrat `birthday-names` lit maintenant l'écran et l'agenda.

---

## Git

- **Une branche par feature** : `feat/auth`, `feat/scraping-youtube`, `fix/timezone-bug`…
- Commits **petits, atomiques**, messages clairs (FR ou EN, mais cohérent).
- **PR vers `main` même en solo** (force la relecture).
- **Après chaque merge sur `main` : vérifier le run CI via l'API GitHub** (`curl -s "https://api.github.com/repos/RudyG93/kstage/actions/runs?per_page=1"` → `conclusion: success`). « Vert en local » ne prouve pas la CI : elle est restée rouge du 17/06 au 05/07 (~68 runs, divergence ICU Node 20 vs 22) sans que personne ne s'en aperçoive.

---

## Journal de bord (docs vivantes)

Après **chaque merge sur `main`**, dans le même mouvement (pas « plus tard ») :

1. **`docs/JOURNAL.md`** — nouvelle entrée en tête : date, branche/commit, quoi, pourquoi, vérification, décisions prises. C'est l'historique daté du projet.
2. **`docs/BACKLOG.md`** — retirer ce qui est fait, ajouter ce qui reste. Rien de terminé n'y reste : le détail va au JOURNAL.
3. **`docs/PROJECT.md §5`** — rafraîchir l'état courant **seulement si** phase/chiffres/pages changent (l'historique ne s'y accumule plus, il va au JOURNAL).

Décisions produit cross-session → aussi dans la memory `project_decisions_ledger`. Pièges scraping → `docs/SCRAPING.md §3`.

---

## Un dépôt sans restes (demande de Rudy, 2026-12-27)

- **Un script, un plan ou un audit terminé se supprime** dans la même PR. Git garde l'historique ; ce qui a été appris va dans `SCRAPING.md` ou `JOURNAL.md`.
- **`npm run knip`** doit rester vide : fichiers, exports et dépendances que rien n'utilise. La CI le vérifie.
- **Un commentaire dit pourquoi**, sans renvoyer à un numéro de lot, une phase ou un document que le lecteur ne peut pas ouvrir.

---

## Discipline de scope

- **Rester strict sur le MVP.** Pousser back sur le scope creep.
- **Pas de sur-modélisation DB** (sub-units, agencies parentes, etc.) tant qu'aucun besoin concret n'apparaît.
- **Déployer tôt et souvent** sur Vercel — visible = motivant, et on attrape les surprises (surtout iOS PWA) au plus tôt.
