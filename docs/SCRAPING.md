# SCRAPING.md — Référence opérationnelle du scraping KStage

Document vivant. Mis à jour à chaque pièce nouvelle découverte ou résolue. Si tu travailles sur un fix scraper, **lis ce fichier en premier** : tous les pièges qu'on a déjà traversés sont listés ici pour éviter de re-galérer.

---

## 1. Architecture des sources

Table `sources` (cf. `supabase/migrations/0001_init.sql` + `0003_scraping.sql`) :

| Colonne           | Description                                                                                                                                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`              | uuid PK                                                                                                                                                                                                                         |
| `name`            | label humain (ex. "aespa SMTOWN", "BABYMONSTER YouTube")                                                                                                                                                                        |
| `url`             | URL canonique de la chaîne YT (`https://www.youtube.com/@handle` ou `/channel/UC...`)                                                                                                                                           |
| `type`            | `youtube_api` \| `kpopofficial` \| `kpop_wiki` \| `kpop_wiki_concerts` \| `kopis` \| `wikipedia` \| `music_shows` \| `community` (colonne `text`, pas un enum PG)                                                               |
| `group_id`        | FK vers `groups.id` (null pour sources groupe-agnostiques comme kpopofficial)                                                                                                                                                   |
| `last_scraped_at` | timestamptz du dernier run **ayant réellement récolté** (≥1 page/lineup fetchée — gaté depuis P0.3, 2026-06-12). Un run en échec total ne le rafraîchit plus : c'est le signal fiable pour détecter une source morte (query §5) |

**Convention** : pour les sources YT, on a **deux catégories** par groupe :

- **Chaîne officielle** (ex. `@aespa`, `@official_i_dle`) — porte les MVs récents, vlogs, performances, lives.
- **Chaîne d'agence** (ex. `@SMTOWN`, `@YGEntertainment`, `@HYBELABELS`, `@theunitedcube`) — peut porter des MVs (notamment historiques pour aespa via SMTOWN, NCT, SHINee), des collabs, des contenus exclusifs.

**Décision** : on garde TOUJOURS les deux (officielle + agence) même si une des deux ne ramène rien actuellement. _Future-proof_ : on ne sait pas ce qu'on voudra ingérer plus tard. La 2-pass scraping (voir §2) filtre proprement les contenus non pertinents.

---

> **Nouvelle source : l'essayer d'abord depuis Vercel**, avant d'écrire son robot. Un site peut répondre au navigateur et se taire face à notre serveur : dbkpop (403), les images de Fandom (403), Lawson Ticket (aucune réponse).

> **Une page se lit avec `patientFetch`** (`lib/scrapers/patient-fetch.ts`), jamais avec `fetch` : trois essais, et la page entière avant de rendre la main. Un passage en lit souvent une quarantaine ; un seul accroc les perdait toutes. Le contrat `robots` le vérifie.

## 2. Stratégie de scraping (YouTube, `playlistItems`)

Le scraper (`src/lib/scrapers/youtube.ts:scrapeGroup`) enchaîne :

1. **`channels.list`** (1 unit) — résout l'URL (`/channel/UC…` ou `@handle`) et renvoie en un appel : l'id de chaîne, la playlist **uploads**, et le `subscriberCount` (persisté dans `sources.channel_id` + `sources.subscriber_count`, migration 0032 — critère de popularité pour la sélection top-30, `spotify_followers` étant inalimentable).
2. **`playlistItems.list`** sur la playlist uploads (1 unit / page de 50, récents d'abord), borné par `maxPages` — défaut **2** (100 uploads récents : un nouveau MV est toujours en tête de playlist pour le cron quotidien). Le **backfill d'onboarding** d'une nouvelle source passe `maxPages` élevé pour remonter tout l'historique.
3. **Gates titre, gratuits** : `detectEventType === 'mv'` → gate strict `isOfficialMvTitle` (§4.1) → `matchesGroup` sur le **titre seul** (§3.10).
4. **`videos.list`** batché sur les seuls candidats survivants (1 unit / 50 ids) — apporte `liveBroadcastContent` + `liveStreamingDetails.scheduledStartTime` : une **premiere programmée devient un event daté dans le futur** (`pickStartAt`), le seul futur que YouTube puisse fournir.
5. Idempotence **batchée** (un seul `IN` sur les source_url candidats), dédup cross-chaînes (§3.9), slug, `mv_kind`, insert.

### Teasers : annoncer les sorties (2026-12-24)

Les vidéos du scan servent aussi à remplir le futur, sans unité de plus.

1. `teasers.ts` : garde les teasers de sortie du groupe (mots entiers, `mentionsArtist`), écarte émissions, objets et concerts, lit le nom entre guillemets ou crochets et la **première** date de sortie de la description. Formats relevés à la main sur 60 vidéos de 30 chaînes : environ 6 sur 10 sont datées. Sans fuseau écrit, l'heure est coréenne.
2. `teaser-ingest.ts` : un teaser daté passe par `ingestComebacks` (fusion à ±3 jours avec les autres sources). Tout teaser est ensuite relié à la sortie dont il parle (`events.teaser_url`, migration 0080).

SM, IVE et CRAVITY n'écrivent pas la date : leurs teasers ne servent qu'au lien. Le résultat est dans `scrape_log.details.teasers` (`dated`, `inserted`, `linked`).

### Quota

**~3-4 units / source / run** (vérifié en réel le 2026-06-13 : 8 sources = 27-28 units) contre **200 avant** (2× `search.list` à 100 units/call). Free tier = 10 000 units/jour → des centaines de sources possibles en quotidien. Le 403 `quotaExceeded` est géré : `QuotaExceededError` → la route arrête les sources restantes proprement et `scrape_log` porte la raison.

> Historique : l'ancienne stratégie « 2-pass `search.list` » (Pass A `order=date` + Pass B `q="<groupe> Music Video"`) est remplacée. La Pass B existait pour contourner la fenêtre étroite d'`order=date` (§3.4) ; la pagination de la playlist uploads couvre l'historique au backfill pour 1 unit/50 vidéos.

### Limite connue : playlist uploads parfois incomplète

La playlist auto-générée `uploads` (`UU…`) d'une chaîne **n'inclut pas toujours toutes ses vidéos publiques**. Cas vérifié au backfill P0.5 : la chaîne `@roses_are_rosie` (Rosé) compte 92 uploads, mais son clip phare « ROSÉ & Bruno Mars - APT. (Official Music Video) » — pourtant hébergé sur cette chaîne (même `channelId` confirmé par `videos.list`) — **est absent de la playlist uploads** (seul le live Grammy y figure). `playlistItems.list` ne peut donc pas le récupérer, quel que soit `maxPages`.

Conséquence : les **chaînes perso de soliste** où le clip studio est exclu de la playlist uploads sont sous-couvertes (Rosé = 1 MV). Les **chaînes de label** (HYBE LABELS, SMTOWN, JYP…) exposent bien leurs MV dans leur playlist uploads — la majorité de la couverture passe par elles, donc l'impact reste circonscrit. C'est le prix de l'optimisation quota P0.4 (`playlistItems` à 1 unit/50 vs `search.list` à 100 units/call). Fallback éventuel (non implémenté) : `search.list?channelId=…&q="<artiste>"` pour ces cas, au coût de 100 units.

---

## 3. Pièges traversés et résolus

> Si tu touches au scraper, **vérifie chaque piège ci-dessous** dans tes changements. Chacun nous a fait perdre du temps en prod.

### 3.1 — HTML entities (résolu 2026-05-28)

**Symptôme** : titres en DB et dans l'UI affichent `aespa &#39;LEMONADE&#39; MV Teaser` au lieu de `aespa 'LEMONADE' MV Teaser`. Les slugs contiennent `aespa-39-lemonade-39-...`.

**Cause** : l'API YouTube renvoie les champs `snippet.title` et `snippet.description` avec des **entités HTML** (`&#39;` pour `'`, `&amp;` pour `&`, `&quot;` pour `"`, etc.). React rend `&#39;` littéralement comme texte.

**Fix** : `src/lib/scrapers/html-entities.ts` — décodeur `decodeHtmlEntities()` (décimal + hex + entités nommées) appliqué en entrée de la boucle scraper, avant tout usage aval (detectType, slug, insert).

### 3.2 — Derivatives MV classés comme MV (résolu 2026-05-28)

**Symptôme** : la page `/mv/[slug]` se remplit de teasers, behind-the-scenes, et performance videos, pas de vrais clips.

**Cause** : `detectEventType` matchait `\bmv\b` → "MV Teaser", "MV Behind The Scenes", "Making of MV" passaient tous en `'mv'`.

**Fix** : `DERIVATIVE_RE` early-return `'other'` dans `detectEventType` (cf. `src/lib/scrapers/youtube.ts:31`). Markers exclus : `behind`, `teaser`, `trailer`, `making of`, `recording`, `rehearsal`, `practice`, `preview`, `highlight medley`, `schedule poster`, `recipe`, `cheering guide`, `performance video`, `dance practice`, `documentary`, `r(ae)cord`, `replay`, `compilation`, `episode`, `ep. N`, `vlog`.

### 3.3 — Mauvaise chaîne CUBE pour i-dle (résolu 2026-05-28)

**Symptôme** : ajout d'une source `@theunitedcube` (United Cube) pour i-dle. Scrape ramène 24 skipped / 0 MV inséré.

**Cause** : la chaîne `@theunitedcube` est l'**umbrella channel** de CUBE Entertainment, partagée entre BTOB, PENTAGON, CLC, i-dle, et d'autres artistes. Les MVs i-dle ne sont **pas** sur cette chaîne. Ils sont sur **`@official_i_dle`** (channel ID `UCritGVo7pLJLUS8wEu32vow`), qu'on scrapait déjà sans en récolter les MVs à cause du piège §3.4.

**Méthode de vérification** (à reproduire pour tout nouvel artiste — cf. §4) :

1. oembed YouTube : `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=<videoId>&format=json` → renvoie `author_url` (la chaîne d'origine du MV).
2. Jina reader : `https://r.jina.ai/<youtube channel URL>` → liste les vidéos visibles + nom de chaîne + handle.

**Fix** : on garde `@theunitedcube` quand même (future-proof, peut héberger des collabs un jour) mais la 2-pass §2 ramène les MVs depuis la bonne chaîne.

### 3.4 — Fenêtre `maxResults=50` order=date trop étroite (résolu 2026-05-28)

**Symptôme** : 0 MV `type='mv'` en prod malgré 8 sources YT actives, alors que les chaînes officielles **contiennent** les MVs.

**Cause** : sur les chaînes officielles K-pop à fort débit d'uploads (i-log vlogs, i-talk episodes, performance videos, behind), les **50 uploads les plus récents** = ~1-2 mois. Les MVs (sortis tous les ~6 mois) sortent largement de cette fenêtre.

**Fix** : la 2-pass §2. Pass B utilise `q="${groupName} Music Video"` qui cible les MVs sur tout l'historique de la chaîne, indépendamment de la date.

> ⚠️ Fix remplacé en P0.4 (2026-06-13) : plus de Pass B — la pagination `playlistItems.list` de la playlist uploads couvre l'historique au backfill (`maxPages` élevé, 1 unit/50 vidéos). Le cron quotidien (`maxPages=2`) capte les nouveaux MVs en tête de playlist.

### 3.6 — Markers derivative en hangul + Reaction + Highlight Clip (résolu 2026-05-28 fin de journée)

**Symptôme** : après activation du fix §3.4 (2-pass search), 104 MVs ingérés, mais audit MCP révèle **18 derivatives mal classés** en `'mv'` (~17%). Patterns récurrents : 11 i-talk episodes "M/V 촬영 비하인드", 3 ILLIT "MV Reaction" / "MV 리액션", 1 SHEESH "M/V REACTION", 1 SHEESH "M/V Highlight Clip #Shorts", 1 CHOOM "M/V HIGHLIGHT CLIP", 1 aespa réagissant à un MV SHINee.

**Cause** : `DERIVATIVE_RE` n'avait que des markers latins. Or :

- Les chaînes officielles K-pop postent massivement en coréen. `비하인드` (behind), `메이킹` (making), `티저` (teaser), `리액션` (reaction), `현장` (on-site/scene), `예고` (preview) — aucun ne matchait.
- `\breaction\b` en anglais manquait aussi (seulement `replay` + `r(ae)cord` étaient là).
- `highlight clip` (différent de `highlight medley` qui était déjà couvert).

**Fix** : étendre `DERIVATIVE_RE` avec les 6 markers hangul + `reaction` EN + `highlight clip` EN. Tests Vitest pour chaque pattern. Le passé se nettoie avec `scripts/audit-mv-titles.ts`.

**Méthode de découverte** (à reproduire après chaque scrape massif) :

```sql
-- Détecte les derivatives potentiels mal classés
select e.slug, e.title
from events e
where e.type = 'mv'
  and (
    e.title ~ '비하인드|메이킹|티저|리액션|현장|예고'
    or e.title ~* '\breaction\b|\bhighlight clip\b'
  );
```

Si la query renvoie quelque chose, lancer le backfill script.

### 3.7 — Faux anniversaries par "Debut" keyword (résolu 2026-05-28 soirée)

**Symptôme** : 6 events `type='anniversary'` apparaissent en DB après scrape, alors que les anniversaires sont censés être générés à la volée (cf. `src/lib/events/anniversaries.ts`). Exemples :

- BABYMONSTER — 'DREAM' (PRE-DEBUT SONG)
- BABYMONSTER — DEBUT MEMBER ANNOUNCEMENT REACTION
- BABYMONSTER — 'BATTER UP' DANCE PERFORMANCE (DEBUT SPECIAL)
- ILLIT — 'Magnetic' #IROHA Focus | PRESS START♥︎
- 미연의 JJ50th Anniversary Fest 2026 비하인드 [i-talk] #248

**Cause** : la regex `/anniversary|debut/` dans `detectEventType` matchait tout titre contenant "Debut" ou "Anniversary" — un mot fréquent dans les retro-clips et descriptions K-pop.

**Fix** : retirer entièrement la ligne `if (/anniversary|debut/.test(lower)) return 'anniversary'` du scraper (cf. `youtube.ts:52`). Les anniversaires sont auto-générés à la volée par `generateAnniversaries()` depuis `members.birthday` + `groups.debut_date` ; le scraper n'a pas à en produire.

**Backfill prod** :

```sql
update events set type='other'
where type='anniversary' and source_url like 'https://www.youtube.com/%';
```

**Méthode de découverte récurrente** : `SELECT count(*), source_url IS NULL FROM events WHERE type='anniversary' GROUP BY source_url IS NULL;` — si on voit des `false` (source_url non-null) c'est qu'un scraper a injecté des fakes.

### 3.5 — Filtre nom de groupe vs variantes Hangul/typographiques (résolu 2026-05-28)

**Symptôme** : MVs i-dle dont le titre est en hangul (`(여자)아이들 'Klaxon' Official Music Video`) ne sont pas reconnus comme "i-dle".

**Cause** : `matchesGroup` normalise avant comparaison (`normalize(text).includes(normalize(groupName))`). `normalize("i-dle") = "idle"`. `normalize("(여자)아이들 (G)I-DLE 'Klaxon' MV") = "여자아이들gidle..."` → contient `"idle"` à partir de la position 1 dans `"gidle"` → **match**.

**Note** : `normalize` est Unicode-aware (`[^\p{L}\p{N}]+/gu`) pour garder hangul/kana, contrairement à la version ASCII-only de `kpopofficial.ts`. Les deux ne sont pas interchangeables.

### 3.10 — Faux positif d'attribution via la description (résolu 2026-06-13, P0.4)

**Symptôme** : « [그녀의 버킷리스트 OST] 이창섭(LEE CHANGSUB) – '너를 그리워하는 밤' MV » (un OST de Lee Changsub, BTOB) inséré comme MV **i-dle**, daté 2021, via la chaîne umbrella United CUBE.

**Cause** : le filtre groupe passait `${title} ${description}` à `matchesGroup`. Or les descriptions des chaînes d'agence se terminent par un boilerplate de hashtags listant **tous** leurs artistes (`#미연 #빅톤 #VICTON #여자아이들 #GIDLE #비투비 #BTOB`) → `normalize("#GIDLE")` contient `"idle"` → match (c'est le mécanisme du §3.5, légitime sur les titres, qui se retourne contre nous sur les descriptions).

**Fix** : `matchesGroup` sur le **titre seul**. Convention k-pop : le titre d'un MV officiel porte toujours l'artiste. Trade-off assumé : un MV dont le titre ne mentionne ni le groupe ni un alias serait raté sur une chaîne d'agence — cas rare, et la chaîne officielle du groupe le porte de toute façon.

**Méthode de découverte récurrente** : tout insert dont le titre ne contient pas le nom du groupe mérite un œil — `select g.name, e.title from events e join groups g on g.id=e.group_id where e.type='mv' order by e.created_at desc limit 20;` après chaque élargissement de sources.

### 3.11 — Élargissement top-40 : 3 faux positifs trouvés au backfill (résolu 2026-06-15, P0.5)

Le passage de 4 à 44 groupes (canary jennie/bts/&TEAM d'abord) a exposé 3 défauts invisibles sur les 4 groupes MVP :

1. **Gate « Official Video » manquant** (`is-official-mv.ts`). Les solistes au format occidental titrent « JENNIE - like JENNIE (Official Video) » (sans « music »). `detectEventType` acceptait déjà `official video`, mais `isOfficialMvTitle` ne whitelistait que `official music video`/`music video`/`mv` → **Jennie = 0 MV** (les deux gates incohérents). Fix : ajout de `official video` à la whitelist. La BLACKLIST (évaluée avant) garde « Official **Lyric** Video »/« **Performance** Video » rejetés.

2. **« MV Shoot Sketch » ingéré comme MV** (`is-official-mv.ts`). BANGTANTV (@BTS) poste surtout des making-of de tournage titrés « … 'song' MV Shoot Sketch - BTS (방탄소년단) » → 8 dérivés insérés en `mv_kind=main`. Fix : `shoot sketch` ajouté à la BLACKLIST. BANGTANTV tombe alors à 0 (les vrais MV BTS sont sur HYBE LABELS).

3. **Crédit de featuring sur-matché** (`group-match.ts`). « LE SSERAFIM (르세라핌) 'SPAGHETTI (feat. j-hope **of BTS**)' OFFICIAL MV » attribué à **BTS** (le `of BTS` du crédit invité contient `bts`). Fix : `FEATURING_RE` retire les parenthèses `(feat…|ft…|with…|prod…)` avant le `matchesGroup`. On garde la sémantique « mention n'importe où » (un nom hangul entre parenthèses reste pris en compte) — pas de matching par préfixe, qui aurait cassé le cas « 'Magnetic' M/V — first single from ILLIT ».

**Leçon** : tester un scraper sur les 4 mêmes groupes ne suffit pas — chaque nouvelle classe d'artiste (soliste occidental, chaîne behind-the-scenes, collab avec featuring) a son piège. Le **canary sur 3 groupes choisis pour leur risque** (soliste / chaîne sketch / nom court) avant le batch complet a payé. Contrôle d'intégrité post-batch : `select source_url, count(distinct group_id) from events where type='mv' group by 1 having count(distinct group_id) > 1;` doit rester vide (aucune sur-attribution).

### 3.8 — `release`/`concert` déduits d'uploads YouTube (résolu 2026-06-12, P0.1)

**Symptôme** : 92 events `release` et 16 `concert` source youtube_api en prod, dont « LEMONADE Recipe » (short makeup), « 'WDA' Cheering Guide », « 'Drift' (Official Audio) », et des promos de concert datées à la **date d'upload** (« Next Stop is…SINGAPORE 2026.06.13 » stocké au 31/05). 4 « releases » le même jour pour un fan d'aespa ; `notify-comebacks` (qui cible `['mv','release']`) pouvait pousser des notifs sur ce bruit.

**Cause** : `detectEventType` classait en `release`/`concert` sur mots-clés (`album`, `single`, `tour`…), or **un upload YouTube ne porte que sa date de publication — jamais la date d'un event réel**. Toute déduction de release/concert depuis un upload est structurellement fausse.

**Fix** : `scrapeGroup` n'ingère plus QUE `type='mv'` (gate `eventType !== 'mv' → skip`, puis gate strict `isOfficialMvTitle`). Répartition des types par source actée : `release` = kpopofficial (annonces datées), `concert` = suggestions manuelles, `music_show` = source dédiée. Au passage, `kpopofficial.ts` insère désormais `type='release'` (une annonce de comeback est une sortie datée sans vidéo — taxonomie MV=clip / Release=audio du 2026-05-27) au lieu du `'mv'` hérité du rename `comeback→mv`.

**Backfill prod** (exécuté 2026-06-12, backup local avant suppression) :

```sql
-- 135 supprimés (92 release + 16 concert + 27 other legacy, tous youtube_api,
-- zéro rating/comment/like dessus ; event_notifications en ON DELETE CASCADE)
delete from events e using sources s
where s.id = e.source_id and s.type = 'youtube_api'
  and e.type in ('release','concert','other');
-- 6 re-typés (les kpopofficial 'mv' sans mv_kind ni slug → 'release')
update events e set type = 'release' from sources s
where s.id = e.source_id and s.type = 'kpopofficial' and e.type = 'mv';
```

**Méthode de découverte récurrente** : `SELECT s.type, e.type, count(*) FROM events e JOIN sources s ON s.id=e.source_id GROUP BY 1,2;` — toute ligne youtube_api avec un type ≠ `mv`, ou kpopofficial ≠ `release`, signale une régression.

### 3.9 — Doublons cross-chaînes : même MV posté par la chaîne du groupe ET du label (résolu 2026-06-12, P0.2)

**Symptôme** : « ICONIC BY MISTAKE », « Tick-Tack », « Cherish (My Love) », « jellyous » présents **2×** sur `/mvs` et dans « Recent comebacks » (le module le plus visible de l'app), avec des slugs `…-official-mv` et `…-official-mv-2`.

**Cause** : HYBE LABELS reposte les MV ILLIT comme **uploads distincts** (videoId et `source_url` différents), titre identique au préfixe « # » près (`#ILLIT (#아일릿) ‘Tick-Tack’…`). La contrainte unique `(group_id, type, start_at, source_url)` ne protège que du re-scrape de **la même URL** — pas du même contenu via deux chaînes. NB : la dédup par videoId ne servirait à rien (les videoId diffèrent) ; il faut une dédup **sémantique**.

**Fix** : `normalizeMvTitle()` (NFKC + lowercase + strip de tout non-alphanumérique Unicode — le « # » tombe, le hangul reste) + check anti-doublon dans `scrapeGroup` : même titre normalisé à **±14 jours** pour le même groupe → skip (`[yt] skip cross-channel duplicate`). Égalité **stricte**, pas d'inclusion : `'Better Things' MV` (2023-08-18) et `'Better Things' MV (æ-aespa Ver.)` (2023-10-06) sont deux events légitimes. Premier arrivé gagne (l'ordre des sources décide de la chaîne conservée). Tests sur les paires prod réelles dans `youtube.test.ts`.

**Backfill prod** (exécuté 2026-06-12) : 5 lignes supprimées — les 3 reposts `#ILLIT`, le `ICONIC …-official-mv-2`, et le legacy `‘SUGAR HONEY ICE TEA’ M/V OUT NOW` (antérieur au câblage du gate §4.1, qui blackliste « OUT NOW » depuis). Garde : zéro rating/comment/like sur les lignes supprimées. Vérifié après coup : 0 paire restante en DB, 0 slug doublon sur `/mvs` en prod.

**Méthode de découverte récurrente** :

```sql
with mv as (select id, group_id, title, start_at::date as day from events where type='mv')
select a.title, b.title from mv a join mv b
  on a.group_id=b.group_id and a.id<b.id and abs(a.day-b.day)<=14
  and regexp_replace(lower(a.title),'[^a-z0-9가-힣]','','g')
    = regexp_replace(lower(b.title),'[^a-z0-9가-힣]','','g');
```

### 3.12 — kpopofficial : l'artiste migre du `gspb_meta_value` vers `.gspb-dynamic-title-element` (résolu 2026-06-16)

**Symptôme** : couverture comebacks **dégradée** (pas une panne totale). `scrape_log` montrait `matched ~10/run` ; le carrousel « upcoming » de la page mensuelle et les éditions JP n'arrivaient jamais en base. Invisible sans inspection : la grille classique passait encore et le cron restait vert.

**Cause** : kpopofficial (Greenshift/WordPress) a déplacé le nom d'artiste du span `gspb_meta_value` vers l'élément de titre dynamique `.gspb-dynamic-title-element`. Sur ces items, `pickArtist(metas)` ne trouvait plus l'artiste — ou renvoyait une valeur parasite (« 2nd Digital Single », date « … JST ») → `matchGroups` → aucun match → comeback **silencieusement skippé**. Sur la page de juin 2026 : 51 items uniques, dont seulement 6 propres en meta, 10 garblés, 35 carrousel entièrement ratés.

**Fix** : lire l'artiste depuis `.gspb-dynamic-title-element` en priorité, `pickArtist(metas)` en fallback (items legacy / fixtures synthétiques). **Strictement non régressif** (les items propres en meta sont non-conflictuels → résultat identique) et **sans risque de donnée corrompue** : `ingestComebacks` ne crée un event que si `matchGroups` matche l'artiste. Régression verrouillée par une **capture réelle datée** `__fixtures__/kpopofficial-june-2026.html` (testée dans `kpopofficial.test.ts`).

**Méthode de découverte** : c'est en construisant cette fixture réelle (règle « real data over fixtures ») que le parser a révélé 0 sur le carrousel ; croisé avec `scrape_log` (la prod parsait encore la grille) → diagnostic « dégradation, pas panne ». **Vérification post-déploiement** : `matched` doit remonter au prochain run du cron `scrape-comebacks`.

### 3.13 — 202 non-MV en `mv_kind='main'` : durée jamais vérifiée + hashtags de label (résolu 2026-07-03)

**Symptôme** : ~20 % du catalogue MV (202/1017) était du dérivé — teasers, behinds, versions Shorts — dont « Gene » (MV de **UAU** attribué à Dreamcatcher) et des « M/V BTS » ASTRO. Signalé par Rudy comme existentiel.

**Causes (3 trous distincts)** :

1. **Durée jamais récupérée** : `videos.list` demandait `part=snippet,liveStreamingDetails` sans `contentDetails` → un « MV » de 30 s passait tous les gates. ~121 lignes de 14-61 s, dont les **versions Shorts** (59-61 s) postées par les chaînes officielles avec le titre exact du clip — qui en plus **bloquaient l'ingestion du vrai MV** via la dédup par titre ±14 j (§3.9).
2. **Blacklist lacunaire** : `촬영` (tournage), `M/V BTS` (behind-the-scenes — PAS le groupe), `MV Highlight/Sketch`, `Shorts M/V`, `Dance Video (MV ver.)`, `Lip ver.`, `Moment Clip`, `Spoiler`, `MV SOON` manquaient.
3. **Hashtags de label dans le group-match** : « 유아유(UAU) 'GENE' MV … #Dreamcatcher_UAU » matchait Dreamcatcher via le hashtag maison. Fix : hashtags strippés du titre éditorial AVANT le match, avec **repli hashtag strictement égal** au nom (`#ENHYPEN` ✓ — certaines chaînes titrent en hashtag — mais `#Dreamcatcher_UAU` ✗).

**Fix** : gate durée `MIN_MV_DURATION_SEC = 75` (les premieres à venir n'ont pas de durée `P0D` → non gatées, rattrapées au re-scan) ; blacklist étendue (title-only — **ne PAS blacklister la description** : les descriptions de vrais MVs contiennent « Teaser : lien » → faux négatifs massifs) ; `stripHashtags` + repli exact dans `matchesGroup`. Le passé se nettoie avec `scripts/audit-mv-titles.ts`.

**Vérification** : SQL zéro pattern restant + 13 fixtures de titres réels prod dans `is-official-mv.test.ts` / `group-match.test.ts`. Post-purge : 815 MVs propres.

### 3.14 — Doublons music_show : l'enrichissement mute la clé d'idempotence (découvert 2026-07-05, **CORRIGÉ 2026-07-11, migration 0040**)

**Symptôme** : le même (groupe, épisode) existait en **double** en DB — une row carrd + une row stage YouTube (14 paires au 2026-07-05, 16 rows au 07-10, le bug grandissait à chaque cycle enrichissement→scrape).

**Cause** : la clé d'idempotence du scraper est `unique (group_id, type, start_at, source_url)` et le cron `enrich-stage-links` **UPDATE `source_url`** (carrd → stage YouTube). Au scrape carrd suivant, la row enrichie ne matchait plus la clé → réinsertion de la row carrd → doublon. Règle générale : **jamais de colonne mutable dans une clé d'idempotence.**

**Fix racine (2026-07-11, migration `0040_events_stage_url.sql`)** :

- Colonne dédiée `events.stage_url` : l'enrichissement écrit là, `source_url` est redevenu immuable. `eventHref` route les music_show sur `stage_url` (le grouping/iCal/digest en dérivent via `eventHref`, zéro autre changement).
- Data-fix : 32 rows enrichies migrées (stage → stage_url, carrd restauré), 16 rows doublons purgées (row la plus ancienne = enrichie conservée ; 0 référence FK, vérifié).
- **Index unique partiel** `events_music_show_group_start_key (group_id, start_at) where type='music_show'` : garantie dure, l'insert du scraper loggue et skippe en cas de violation.
- Piège d'exécution : la purge doit précéder la restauration de `source_url` dans la même migration, sinon la contrainte unique 4-tuple explose (constaté au 1er apply, transaction rollbackée).

La dédup display-level de `groupMusicShowEpisodes` est **conservée en défense en profondeur**.

### 3.19 — Backfill « profond » fantôme : max-pages=12 par défaut + quota silencieux (découvert et corrigé 2026-07-13)

**Symptôme** : BTS = 3 MVs, LE SSERAFIM = 4, 31 groupes pré-2024 sous 6 MVs — après DEUX « re-backfills globaux » censés être exhaustifs.

**Trois causes empilées** (aucune n'était le matcher, vérifié sain) :

1. `scripts/backfill-youtube.ts` avait `max-pages=12` **par défaut** (~600 vidéos/chaîne). L'horizon DB collait exactement à cette fenêtre (WEi : plus vieux MV = le ~600ᵉ upload). Le run « --max-pages=100 » du 12/07 ne ciblait que les 14 nouvelles chaînes via `--slugs`.
2. `--new` filtre `last_scraped_at IS NULL` → **0 source** dès que le cron quotidien est passé (il pose last_scraped_at partout). Un run profond ne doit JAMAIS utiliser `--new`.
3. Un 403 quota en plein run tronquait la couverture **en silence** (aucune trace : les scripts manuels n'écrivaient pas dans scrape_log).

**Fausse piste consignée le 12/07** : « catalogue BTS trop profond dans HYBE LABELS pour la pagination uploads » — FAUX. HYBE LABELS = 3 375 vidéos = 68 pages, paginées intégralement jusqu'à 2008 en vérification. Aucune chaîne du roster ne dépasse le cap API de 20 000 items.

**Fixes** : `--max-pages=0` = illimité ; `--budget=<units>` (défaut 9000) avec arrêt propre + liste de reprise `--slugs=…` ; **cache de pages par uploadsPlaylistId** partagé entre sources du run (HYBE ×12 sources, SMTOWN ×10 → −40 % d'units) ; ligne scrape_log `youtube_backfill` par run. **Run complet du 13/07 : 173 sources, 3 720 units (un seul jour de quota), +1 155 MVs (1 070 → 2 225), 0 sur-attribution.** Restes légitimes : Soojin (3 clips réels), TRI.BE (chaîne introuvable), FIFTY FIFTY (catalogue court) ; ères sous ancien nom (BEAST→Highlight) et solos de membres = classes distinctes, hors scope.

### 3.18 — Time-shift carrd : l'heure d'un épisode révisée crée un doublon (découvert et corrigé 2026-07-12)

**Symptôme** : « tous les music shows du 11/07 doublés » (Rudy) — Music Core 954 affiché deux fois, avec le même lineup.

**Cause** : le carrd a changé l'heure de l'épisode (« 3:15pm » → « 3:20pm ») entre deux scrapes. L'idempotence du cron ET les clés de fusion d'affichage étaient sur `start_at` EXACT → une 2ᵉ row par groupe (15:20) à côté de la 15:15, invisibles pour l'index unique `(group_id, start_at)` comme pour la réconciliation (tous keyés start_at).

**Fix** : **un show n'a jamais deux épisodes le même jour** — tout passe au jour KST :

- cron : l'existence est cherchée dans les bornes du jour KST (`kstDayBounds`) ; time-shift → **UPDATE** de start_at/episode ; rows surnuméraires du même jour → purge (self-heal, compteur `updated`) ; la réconciliation balaye le jour entier ;
- affichage : `groupMusicShowEpisodes`/dédup fusionnent par `title|kstDayKey` (plus par instant exact).
  Purge one-shot des 3 rows 15:15 (notifs détachées). Un seul cas dans tout l'historique.

### 3.16 — Music shows : interview liée comme stage, typo de lineup, fantômes de lineup révisé (corrigés 2026-07-11)

Trois défauts distincts trouvés sur le SEUL épisode M Countdown EP.936 (09/07) :

1. **Stage-link = interview** : « '컴백 인터뷰' i-dle … EP.936 | Mnet 방송 » scorait +3 (EP+방송 et « | ») → liée comme stage. Fix : malus -5 dans `rankStageCandidates` sur 인터뷰/interview/비하인드/behind/메이킹/making/리액션/reaction/백스테이지/셀프캠/직캠/fancam/TMI/소감 — un vrai passage n'en porte aucun.
2. **Typo source → groupe manqué** : le carrd écrivait « Heart2Hearts » (Hearts2Hearts a raté l'épisode). Fix : `matchGroup` tolère 1 édition (`withinOneEdit`, group-match.ts) sur les clés normalisées ≥ 8 chars — jamais sur les noms courts (izna, i-dle). Et `unmatched_sample` est désormais PAR SHOW (le cap global de 20 masquait ce raté).
3. **Fantômes de lineup révisé** : 5 rows Music Bank 10/07 créées le 04/07 puis retirées du lineup final — jamais diffusées, jamais nettoyées. Fix : le cron **réconcilie** les épisodes FUTURS (lineup ≥ 3 entrées) en supprimant les rows carrd des groupes absents du lineup ; jamais sur le passé.

### 3.17 — DERIVATIVE_RE sur titre+description : la tracklist tue le MV (découvert et corrigé 2026-07-11)

**Symptôme** : « Hearts2Hearts 'Lemon Tang' MV » (SMTOWN, 22/06) silencieusement absent malgré une source seedée et scrapée chaque jour.

**Cause** : `detectEventType` appliquait l'early-reject dérivés à `titre + description` — et la piste 05 de l'album s'appelle « Secret Recipe » : `\brecipe\b` (ajouté contre les vidéos de cuisine) matchait la TRACKLIST de la description → 'other' → skip **sans log**.

**Fix** : le gate dérivés passe sur le **titre seul** — même principe que l'attribution §3.10 (la convention k-pop met la nature du contenu dans le titre ; les descriptions sont du bruit : tracklists, liens teaser). `isOfficialMvTitle` re-filtre déjà les dérivés en aval. Re-backfill global des 159 sources lancé après le fix pour récupérer les MVs perdus. Règle générale : **tout gate négatif se joue sur le titre, jamais sur la description.**

### 3.15 — Doublon same-source kpopofficial : placeholder puis album finalisé sous 2 URLs (découvert 2026-07-10, corrigé 2026-07-11)

**Symptôme** : le même comeback apparaît 2× au calendrier futur — ex. fromis_9 « Comeback with Full Album in July 21 » (`/album/fromis-9-comeback/`, inséré le 07-06) puis « 2nd Album – Glow ME » (`/album/fromis-9-glow-me/`, inséré le 07-08). Même source, même groupe, ±1 jour. Cas identique tripleS au 2026-06-01.

**Cause** : l'idempotence d'`ingestComebacks` est par `(source_url, group_id)`, et la dédup ±3 j excluait explicitement la même source (`.neq('source_id', …)`) — elle ne visait que le cross-source. kpopofficial publie une entrée d'annonce (placeholder) puis une entrée album distincte : 2 `source_url` → les deux passent.

**Fix** : le `.neq('source_id')` est retiré — la fenêtre ±3 j par `(group_id, type='release')` couvre toute source, y compris la même. Tradeoff assumé : deux vraies releases d'un même groupe à < 3 j seraient fusionnées (rare ; déjà accepté cross-source). Purge one-shot des 2 cas connus dans la migration 0040.

### 3.20 — Couverture music-shows non datée : un lineup PÉRIMÉ masque le fallback (découvert et corrigé 2026-07-17)

**Symptôme** : l'Inkigayo #1318 du 19/07 restait « Lineup TBA » dans l'app alors que le board SBS le publiait déjà en texte. Le fallback `sbs-inkigayo` n'était jamais consulté.

**Cause** : `aggregateLineups.wellCovered` (aggregator.ts) validait un show dès qu'UN lineup avait ≥ `MIN_LINEUP` (3) artistes — **sans regarder la date**. Le carrd primaire traînait encore l'épisode de la semaine PASSÉE (1317, ≥3 artistes) → le show paraissait couvert → les 6 fallbacks broadcasters ignorés.

**Fix** : `wellCovered` exige désormais un lineup ≥ MIN_LINEUP **ET daté d'aujourd'hui-KST ou plus tard** (`kstDayKey(l.startAtIso) >= kstDayKey(now)`). L'épisode du JOUR compte couvert (le run post-diffusion 22:00 KST ne doit pas re-déclencher les 6 fallbacks). Au passage : `aggregateLineups` prend des **sources injectables** — les tests exercent la VRAIE logique (l'ancien helper dupliqué dans le fichier de test avait divergé, sans MIN_LINEUP ni remplacement same-day). Piège connexe : le fetch d'un board broadcaster peut revenir **silencieusement vide** (Jina transitoire, ni erreur ni `fallbacksUsed`) — re-runner le cron, ça passe au run suivant.

### 3.21 — Source seedée sans backfill profond reste à 0 MV (leçon récurrente 2026-07-17)

**Symptôme** : 82MAJOR / 8TURN scrapés quotidiennement par le cron mais toujours à **0 MV visible**.

**Cause** : le cron quotidien `scrape-youtube` ne pagine que la **tête** de la playlist uploads (fenêtre récente). Une chaîne fraîchement seedée dont les MVs sont anciens/enfouis n'est jamais atteinte par le cron seul.

**Fix** : après l'ajout d'une chaîne, lancer **`backfill-youtube.ts --slugs=X --max-pages=0`** (pleine profondeur) pour l'onboarding. Piège PowerShell : la virgule de `--slugs=a,b` est mangée par le shell → **quoter l'argument** (`"--slugs=a,b"`) ou lancer un slug à la fois. **Soldé structurellement (2026-07-18, 0062)** : le cron fait désormais un deep re-scan rotatif (les N sources les plus anciennement `last_deep_scan_at` sont re-paginées à fond à chaque run, cycle ~hebdo).

### 3.22 — Numéros d'épisodes du carrd décalés : l'autorité = Wikipedia « Chart winners » (découvert et corrigé 2026-07-18)

**Symptôme** : Music Bank du 2026-07-17 affiché « #1295 » — c'était l'épisode **1299** ; Inkigayo 07-12 « #1317 » = 1318 ; conflit arithmétique visible (« #1294 » au 05/06 + 5 épisodes hebdo entre = impossible).

**Cause** : `episode_number` parsé du carrd, non fiable (décalage constaté ~4). Aucune source ne vérifiait.

**Fix** : `scripts/backfill-episode-numbers.ts` — pages « List of {show} Chart winners (YYYY) » (en.wikipedia, paires `! scope="row" | 1,299` + `{{dts|July 17}}`) = autorité ; validateur qui REFUSE une autorité incohérente en interne (cas réel : Music Core #952 dupliqué → non appliquée) ; le cron **ne peut plus écraser** un `episode_number` existant (le carrd ne comble que le null). Re-lancer le script après chaque lundi pour les épisodes frais. Le check santé `episode_numbering_conflicts` surveille en continu. Corollaire découvert : les épisodes MB des 19/26 juin (0 stage, hors autorité, 0 upload KBS) sont vraisemblablement des lineups fantômes du carrd (show en pause).

### 3.23 — Facturation hangul/membre dans les titres broadcasters : aliases par groupe (découvert et corrigé 2026-07-18, migration 0061)

**Symptôme** : 3 stages du Music Bank 1295 jamais liés — « Forever July - 선미 » (hangul seul), « So Good - 기현 (몬스타엑스) » (membre + groupe hangul), « Ice Cream - 연준 » (membre solo, AUCUNE mention du groupe TXT).

**Fix** : colonne `groups.name_aliases text[]` (hangul officiel, rebrand, **membre facturé**), consommée par `matchesGroup(text, name, aliases)` dans stage-links ET `matchGroup` des lineups. Ajouter l'alias à chaque nouveau cas (le check santé `episodes_missing_stages` les révèle).

### 3.24 — Discovery : homonymes et doublons de chaîne (découvert et corrigé 2026-07-18)

**Deux pièges du seed auto** : ① une chaîne étrangère homonyme passe le gate ≥2 hits (« Our Birthday » AMV 2025 seedée sur le girl group OURBIRTHDAY né en 2026) → garde : hits tous antérieurs au debut (marge 180 j) = pas de seed ; ② la même chaîne existe sous `/channel/UC…` ET `/@handle` → le check « déjà présente » par URL seul a créé des sources doublons (7 paires purgées) → dédup par `channel_id` EN PLUS de l'URL. Même classe côté MusicBrainz : l'artiste eurodance italien « Antares » (score 100) a fourni 4 faux membres au boys group k-pop → `pickArtistMatch` rejette un `country` présent ≠ KR.

### 3.25 — Music shows : le lineup prévisionnel n'est pas la vérité (bascule 2026-08-21)

**Symptômes cumulés** (retour Rudy) : numérotation incohérente, épisodes irréguliers, passages d'artistes manquants, scènes qui n'arrivent que des jours plus tard.

**Cause commune** : tout partait d'un lineup **prévisionnel** capté dans une fenêtre étroite, et rien ne repassait derrière. Mesuré sur 13 semaines — 20 épisodes jamais collectés, 22 % des passages sans vidéo (`stage_url` cherché dans `[H-12 h, H+4 j]` de **publication** : une scène postée le 5ᵉ jour était rejetée définitivement), et des passages fantômes (M Countdown EP.941 portait 10 groupes alors que l'épisode était un spécial « MCD Summer Camp »).

**Bascule** : la vidéo du diffuseur est l'autorité. Son titre porte la **date de diffusion** en `YYMMDD` — `Mnet 260820 방송`, `@뮤직뱅크(Music Bank) 260821`, `| 쇼! 음악중심 | MBC260815`, `@SBS Inkigayo 260816`, `| Show Champion | EP.608 | 260819`, `[THE SHOW] 260811 방송` — présente sur **83 à 98 %** des vidéos de show selon la chaîne. Mnet et Show Champion y ajoutent le numéro d'épisode. `broadcast-harvest.ts` la lit, `aired-lineups.ts` en déduit l'épisode, le lineup réel et `stage_url` (plus aucune fenêtre de publication). Cron `aired-shows` 3×/jour — **API YouTube + API Wikipedia uniquement**, donc hors de la limite « 1-2 fois par jour » qui vise le scraping de sites tiers.

**Quatre gardes, chacune née d'un faux positif vu en dry-run** (les 291 créations ont été relues avant application) :

1. **Mots entiers obligatoires** dès qu'un match écrit en base → `mentionsArtist`, jamais `matchesGroup` (qui teste une sous-chaîne sur le titre sans séparateurs). « ㅣKPOP LIVE STREAM » contenait « ive » → passage d'IVE inventé. Corollaire : un nom de ≤ 3 caractères doit tomber sur **un mot**, sans recollage — « I've been in love » donne les mots `i` + `ve`, recollés en `ive`.
2. **Pas d'index de noms de membres** sur un titre libre : « fan » (NouerA), « jin » (BTS), « kim » (VVUP), « junmin » (xikers) fabriquaient 119 passages. Le nom du groupe figure de toute façon dans ces titres. (Le cron lineups, lui, reçoit un nom d'artiste déjà isolé : la règle y reste valable.)
3. **Une vidéo qui nomme deux artistes du roster ne prouve rien** — un titre de chanson peut être un nom de groupe (« hrtz.wav - Highlight »). La chanson est d'ailleurs retirée avant de chercher (`creditOf`) : KBS, SBS et The Show l'écrivent avant l'artiste, les autres après. « ONEWE - … (Dreamcatcher) » était allé chez Dreamcatcher tant qu'ONEWE n'avait pas de page.
4. **Longueur minimale dépendante de l'écriture** : 2 syllabes hangul portent autant d'information que 5 lettres latines. Le seuil unique à 3 jetait tous les alias hangul courts — TXT restait invisible sur 7 épisodes où son slot solo est titré « 연준 ».

**Régularité : arbitrer par la numérotation, pas par le calendrier.** Un dimanche sans épisode ne prouve rien (déprogrammations 결방 fréquentes). Inkigayo #1317 (28/06) → #1318 (12/07) : numéros consécutifs à 14 jours, donc le 05/07 n'a jamais existé. Sur 9 trous calendaires, **8 étaient des déprogrammations** (Coupe du monde) ; seul M Countdown #937 manque vraiment. `findMissingEpisodes` ne signale donc que les créneaux situés dans un **saut de numérotation**. Corollaire : `ShowDescriptor.weekly` — The Show ne diffuse plus toutes les semaines (4 épisodes en 2026, numéros consécutifs à deux semaines d'écart).

**Le numéro est une propriété de l'ÉPISODE.** `events.episode_number` et `show_episodes.episode_number` étaient renseignés indépendamment : Music Bank du 21/08 affichait « #1304 » sur 5 tuiles et rien sur 2 ; The Show du 14/07 portait deux numéros. Il se recopie désormais depuis `show_episodes`, jamais redécouvert. L'autorité Wikipedia (§3.22), restée un script manuel depuis juillet donc jamais exécutée, tourne maintenant dans le cron.

**Ce qu'on ne fait pas** : purger automatiquement un passage qu'aucune vidéo ne confirme. Un diffuseur ne poste pas toutes ses scènes — la liste part en revue humaine (`episodes_unconfirmed_lineup`), et elle sert autant de **détecteur d'alias manquants** que de fantômes.

---

---

**La scène entière, et là où elle s'ouvre (2027-01-02).** Les diffuseurs postent dix vidéos par passage. `stageScore` garde la scène entière : ni « FAN PICK CAM », « 원픽캠 » ou « 보컬캠 » (un seul membre), ni « [THE SHOW CHOICE] » (le rappel du gagnant), ni « [BEST ROOKIE] » (un bilan, fait d'archives). The Show écrit ses titres avec un tiret long.

MBC et SBS bloquent leurs scènes **au Japon**, et seulement là : 629 sur 629, relevées une par une depuis Tokyo. MBC y laisse son plan large (« [#음중풀캠] », la moitié des passages), SBS sa prise unique (« [단독샷캠4K] », un sur sept). `events.video_blocked_in` garde les pays, `stage_alt_url` l'autre vidéo, et `lib/events/stage-video.ts` choisit selon le visiteur. L'API de YouTube le dit sans frais de plus (`contentDetails.regionRestriction`) : le robot des clips le relit chaque nuit pour toutes nos vidéos.

### 3.26 — Source primaire muette trois mois, et un lineup redaté chaque semaine (corrigés 2026-12-23)

**Symptôme** : le calendrier annonçait Music Bank les 11, 18 et 25/12/2026, avec le même lineup, pendant quatre semaines de pause.

**Causes**, chacune silencieuse :

1. **Le carrd a déménagé** (`liveshowupdatess` → `liveshowupdates`). L'ancienne page répond 200 avec un simple bouton : 0 section, donc 0 lineup, donc `primary_ok: true`. Dernière récolte réelle : 2026-09-08. → `hasShowSections` lève si aucun bandeau de show n'est trouvé (les bandeaux restent affichés pendant les pauses).
2. **KBS garde son dernier lineup affiché** pendant une pause, et le parser le datait du prochain vendredi. → la date vient du marqueur `<<뮤직뱅크 X월 Y일 출연자>>`, seule à dater ce lineup.
3. **Plage 결방 lue comme deux dates** : « 12월 13일(일) ~ 1월 3일(일) » ne donnait que les bornes. → une plage couvre chaque semaine.

**Garde générale** : `dropPreempted` écarte tout lineup daté d'un jour de `show_preemptions`. La page Mnet ne porte aucune date : c'est sa seule protection.

**L'alerte de la veille regarde la date** (2027-01-01) : elle se taisait dès qu'un programme de l'émission était lu, même vieux de deux semaines. Celui du 19 décembre a couvert le faux Music Core du 2 janvier (`showsWithoutLineup`).

**Leçon** : « 200 et 0 résultat » n'est pas un succès. Une source doit prouver que la page est la bonne avant de dire qu'elle est vide.

### 3.27 — Un nom court est dans tous les mots (corrigé 2026-12-24)

- **Titre** : `matchesGroup` compare des **mots entiers** pour les noms latins. « IVE » n'est ni dans « Give », ni dans « Anniversary ». Le coréen se cherche toujours à l'intérieur, à cause des particules collées (« 에스파의 »).
- **Chaîne** : `isChannelOf` n'accepte que le nom exact, plus « Official », « Music », « TV »… « Kevin Kade » n'est pas la chaîne de Kevin. **Le nom exact ne suffit pas toujours** : « Natty » et « PaulKimMusic » étaient deux autres chanteurs. Comparer `sources.channel_id` au lien YouTube de la fiche MusicBrainz les montre.
- **Lettres détachées** : un titre envoyé depuis un Mac peut arriver en `NFD`. Il s'affiche pareil, mais aucune expression coréenne ne le reconnaît. `normalize('NFC')` avant toute lecture.

Le nom d'un **soliste** demande plus : c'est souvent le prénom d'un autre (« JANG MINHO », « PARK WOO JIN », « Jeon Yu-jin »). Avant d'**écrire** un passage d'après un titre, passer par `namesSoloist` (2026-12-30).

### 3.28 — Nettoyer un titre sans abîmer la chanson (2026-12-24)

`lib/events/song-title.ts`. Entre guillemets, YouTube cite la chanson : on n'enlève que les crédits et la traduction entre parenthèses (« 오늘만 I LOVE YOU » reste entier). Hors guillemets, tout ce qui entoure la chanson part. Ajouter une règle = ajouter le vrai titre dans `song-title.test.ts`.

## 4. Découverte de chaînes pour nouveaux artistes

> **Fait** : couverture étendue des 4 groupes MVP à **44 groupes** (top ~40 actifs). Discovery menée par workflow multi-agents **oembed** (la méthode ci-dessous, scalée) : chaque MV récent réel est oembed-vérifié pour identifier la **vraie chaîne hôte** (officielle + umbrella label). Les chaînes vivent dans la table `sources`, leur passé se lit avec **`scripts/backfill-youtube.ts`**. Prérequis schéma : `UNIQUE(url, group_id)` (migration 0033) pour réutiliser une chaîne umbrella sur plusieurs groupes. Résultat : ~340 MV ingérés, 0 sur-attribution (aucun MV sous 2 groupes). Pièges trouvés et corrigés en route : gate « Official Video » (§3.11), « shoot sketch » (§3.11), crédit featuring sur-matché (§3.11).

Quand on étendra le roster, **ne pas refaire l'erreur §3.3** : ne jamais ajouter une chaîne sans la vérifier.

### Méthode de vérification rapide (validée 2026-05-28)

Sans clé API, sans dépendance, marche pour toute candidate :

1. **Identifier un MV connu** de l'artiste sur YouTube (ex: chercher "{artist} {known song} Official Music Video" via Google ou YT search). Récupérer le `videoId` (11 chars dans `youtube.com/watch?v=<id>`).
2. **oembed query** (public, sans auth) :
   ```
   https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=<videoId>&format=json
   ```
   Retourne `{ title, author_name, author_url, ... }`. `author_url` = la **vraie chaîne** qui a uploadé ce MV.
3. **Confirmation visuelle** via [Jina reader proxy](https://r.jina.ai/) (public, gratuit, contourne le consent YT et les pages JS-only) :
   ```
   https://r.jina.ai/<channel URL>
   ```
   Retourne le contenu rendu de la page chaîne : liste de vidéos visibles + nom de chaîne + handle.

Cette méthode a évité l'erreur du PR-B initial où on avait choisi `@theunitedcube` (umbrella CUBE Entertainment) au lieu de `@official_i_dle` (channel ID `UCritGVo7pLJLUS8wEu32vow`) pour les MVs i-dle. Cf. [[reference-yt-channel-discovery]] memory.

### La chaîne de l'agence, reliée toute seule (2026-12-28)

`src/lib/sources/label-channels.ts`, au début de chaque passage de `scrape-youtube`. Un artiste ajouté par le robot n'avait que sa propre chaîne ; ses clips sortent souvent chez son agence (oftheblue chez JYP). **Une chaîne partagée par trois groupes de la même agence est la sienne** : tout artiste de cette agence y est relié. Les solistes ne comptent pas, sinon la chaîne d'i-dle deviendrait celle de Cube.

`src/lib/sources/own-channels.ts` donne à un groupe **sa chaîne** (celle de ses liens) s'il n'en a aucune à son nom, et à un soliste la sienne et **celles de son groupe tant qu'ils ont la même agence** (Moon Byul chez Mamamoo, mais pas Wonho chez MONSTA X, qu'il a quitté). Le robot « Solistes » crée la page et ses anciens clips ; sans chaîne reliée, elle n'aurait jamais eu les suivants.

### La page d'un soliste sur Kpop Wiki (2026-12-28)

`recover-mvs` lit la discographie de l'artiste sur Kpop Wiki. « Jimin » y est une page d'homonymes : le robot cherche « Jimin (BTS) », d'après le groupe où se trouve sa fiche de membre. Sans groupe d'origine en base (Taeyeon, Crush), la page se reconnaît au compte Instagram ou à la date de naissance. Son adresse est gardée dans `groups.wiki_page`, et sert aux robots des disques et des sorties. Un nom de scène à part (« Agust D » pour Suga) se met dans `name_aliases`, sinon ses clips sont refusés.

### Tous les clips d'un artiste, d'après Kpop Wiki (2026-12-30)

`scanFandomDiscography` lit **toutes** les pages de sorties de l'artiste, cinquante par requête. Sur ses propres disques, une vidéo que le wiki appelle « Music video » est son clip, même si le titre ne dit pas « MV » (TRI.BE, Jay Park, Huh Yunjin) ou ne le nomme pas (Handong). Sur un disque à plusieurs, comme une bande originale, il faut son nom. Le titre garde un droit de refus : teaser, coulisses, répétition, sauf dans le nom de la chanson. « Live », « Stage » ou « Performance » ne comptent plus quand le titre dit aussi « M/V », et 45 secondes suffisent au lieu de 75 (« Umm... Life » de BIBI). Ce qui a été écarté est dans `scrape_log`, `recover_mvs`, `refused`.

Le même passage donne à un soliste son nom coréen et son nom de naissance, lus sur sa page, quand ils manquent (`completeSoloist`). Jamais un nom qu'un autre artiste porte déjà : « 비비 » est BIBI et ViVi.

Pour contrôler à la main : le navigateur peut lire l'API de Kpop Wiki et `youtube.com/oembed`, le shell non.

### La page d'un membre qui sort un disque seul (2026-12-30)

`src/lib/scrapers/soloists.ts`, robot « Solistes ». La page du groupe sur Kpop Wiki mène à celle de chaque membre, sous son nom exact ; sa discographie dit s'il mérite sa page (`deservesPage`). **Ne pas partir de la catégorie « Male/Female soloists »** : Jung Kook, V et Irene n'y sont pas. Le nom est celui de la page du wiki (« Evan », et plus « Heeseung »), l'ancien devient un alias, sauf si un autre membre du site le porte. Si un autre artiste porte déjà ce nom, il le garde, et le nouveau s'appelle « Mark (GOT7) » : deux artistes du même nom, et aucun robot ne sait à qui donner « MARK (마크) ».

Dans un **programme d'émission**, on n'écrit souvent qu'un prénom. `music-shows/on-air.ts` compte des personnes, pas des fiches (Kei en a trois). S'il y a plusieurs porteurs, ou si c'est un membre sans page, il faut un disque ou un clip de lui dans les huit semaines. Sinon le nom part dans `lineup_unmatched`.

### Stratégie de discovery proactive (robot `discover-channels`, le lundi)

1. **Requête YouTube search globale** : `search.list?type=video&q="${artist} Official Music Video"&maxResults=20` (sans `channelId`).
2. **Histogramme des `channelId`** sur les 20 résultats → la chaîne qui revient le plus souvent est probablement la chaîne hôte des MVs.
3. **Validation** : pour chaque chaîne candidate top-3, faire `search.list?channelId=X&q="${artist}"&maxResults=10` et compter combien de résultats. Une chaîne avec ≥3 résultats `q="${artist}"` est très probablement la bonne.
4. **Output humain** : afficher les 3 candidates avec name, handle, count, et liens directs vers la chaîne (`youtube.com/channel/<id>`). L'opérateur (Rudy) confirme et le script fait l'INSERT en DB.

### Runbook « compléter un groupe à 0 MV » (fait R11, 2026-07-14)

Le script existe : **`scripts/discover-mv-channels.ts slug1,slug2`** (histogramme des `channelId` sur `search.list q="{name} MV"`). Cas typique : un groupe debut auto-créé n'a QUE sa chaîne perso seedée, mais ses clips vivent sur la **chaîne du label** (NEXZ/KickFlip→JYP, YOUNITE→BRANDNEW, POW→GRID, BADVILLAIN→BPM, Candy Shop→Brave). Enchaînement :

1. `discover-mv-channels.ts <slugs>` → identifie la vraie chaîne hôte (la plus fréquente ; ignorer les homonymes — « Nowadays » ramenait Lil Skies/PnB Rock, « Candy Shop » ramenait 50 Cent).
2. Ajouter la chaîne au groupe dans la table `sources` (respecter la **casse existante** de l'URL umbrella : `@JYPEntertainment` déjà utilisé par 6 groupes).
3. `backfill-youtube.ts --slugs=… --max-pages=0` : l'**attribution est par filtre-titre** (`matchesGroup`, §3.10) — pas de flag `is_shared`, le même `@JYPEntertainment` sert N groupes, chacun ne garde que ses titres. Le `pageCache` partage la playlist umbrella entre sources d'un run (JYP paginé 1×, KickFlip = 2 units). **65 MVs** récoltés en R11.

⚠️ **Couplage nom-de-groupe ↔ matching MV** (piège R11) : `matchesGroup` exige que **le nom DB du groupe apparaisse dans le titre du MV**. Renommer un groupe dont les MVs portent un autre libellé casse l'ingestion future — ex. « NOWZ » renommé alors que les clips sont titrés « NOWADAYS(나우어데이즈) » → `matchesGroup` échoue, futurs MVs manqués. Avant de renommer un groupe : vérifier que le nouveau nom est un sous-mot des titres de ses MVs, sinon prévoir un alias.

⚠️ **`discover-mv-channels.ts` prend des SLUGS, pas des noms** (passer « TRENDZ » au lieu de « trendz » retourne 0 candidat silencieusement).

### Mode `--thin` : balayage des groupes à catalogue fin (2026-07-17)

`discover-mv-channels.ts --thin --limit=N` cible **automatiquement** les groupes à ≤ 1 MV visible (les ~34 identifiés au 2026-07-17). ~205 unités quota/groupe → `--limit=20` ≈ 4 100 u (quota jour 10 000, le scrape quotidien en prend ~500). Sortie = candidats à REVIEW humaine (jamais d'auto-seed) → ajout dans `sources`, puis backfill. Le cron hebdo `discover-channels` (lundi) fait le fond de tâche en continu (pool élargi à tout catalogue fin + rotation déterministe).

### File « Lineup unmatched » : artistes des music-shows hors roster (2026-07-17)

Table `lineup_unmatched` (migration 0059, deny-all RLS) alimentée par le cron `scrape-music-shows` (collecteur PUR anti-bruit `unmatched.ts` : rejette `~`, préfixes `**`, segments MC/special-stage, parenthèses tronquées ; +1 occurrence/run, union des shows). Surfacée dans **/admin** (section « Lineup unmatched », tri par récurrence) : bouton **Create via fandom** (`ingestNamedGroups` = dossier complet) / **Ignore**. `already-in-db` sort de la file auto ; échec fandom reste `pending` pour création manuelle.

Depuis le 2026-12-24, le robot Sorties lit l'audience de chaque nom (`lineup-audience.ts` : fiche Fandom, abonnés YouTube, fans Deezer), 40 par passage, relue tous les 14 jours. Un groupe déjà sur le site sous son nom latin est reconnu par sa fiche : son nom coréen rejoint `name_aliases`. L'admin ne montre que ceux que `standsOut` retient.

### Discographies Apple Music (2026-12-27)

`lib/scrapers/apple-albums.ts`, table `apple_albums`. API ouverte (`itunes.apple.com/lookup`), cent artistes par demande, une demande toutes les 3,2 secondes. Mesuré le 2027-01-02 : la réponse est la même par 25, 50 ou 100, et les cent plus gros catalogues (4 800 disques) prennent 18 secondes.

- **Un numéro n'existe pas partout.** Quatre familles de boutiques : États-Unis (Europe et Amérique avec), Japon, Corée (Taïwan et Hong Kong avec), Indonésie (Asie du Sud-Est avec). Toute adresse passe par `appleAlbumOf` (`lib/discs/stores.ts`).
- **Un duo porte le numéro d'un autre artiste** : c'est l'ordre de la réponse qui dit à qui est le disque.
- **Les noms sont bavards** (« The 2nd Mini Album 'Overdose' - EP ») : `lib/discs/album-title.ts`, essayé sur 4 362 vrais noms.
- **Une édition n'est à jeter que si l'original est en vente** : « Girls » d'aespa n'existe qu'en « Apple Music Edition ».
- **Une réponse vide est une panne** : le passage s'arrête, rien n'est effacé.
- **Les homonymes, et les pages mêlées** (AVION, 2004 et 2024) : une page n'est prise qu'avec un disque du même titre et des mêmes jours qu'un clip connu ; elle est refusée si la plupart des disques précèdent les débuts.
- **Le même disque sous deux noms** : traduit, un nom par boutique, ou réédité. `lib/discs/merge.ts`, d'après 3 830 vrais disques.

### Fiches MusicBrainz (2026-12-27)

`lib/scrapers/discography.ts`, table `discs`. La page Spotify de chaque disque, et les réseaux sociaux qui manquent :

- **Leur serveur répond souvent 503** (« busy ») : `mbFetch` réessaie toutes les 1,1 seconde, huit fois au plus. Au bout de trois artistes sans réponse, le passage s'arrête.
- **Les homonymes** : l'artiste se retrouve d'abord par son compte Instagram, s'il n'est noté que sur une fiche. Jamais par sa chaîne YouTube : une maison y publie plusieurs groupes (KISEO et IHOTEU). Sinon par son lien Spotify (`/url?resource=…&inc=artist-rels`), si la fiche est coréenne ou porte un de nos disques : le lien peut être celui d'un autre (« A.C.E » menait à « ACE »). À défaut, sous tous ses noms connus (nom et alias), parmi cinquante résultats, **et** avec un disque du même titre qu'un clip ou qu'un disque Apple Music de chez nous, à moins de quatorze jours. WayV s'y appelle « 威神V », et Minnie passe après Memphis Minnie.
- **`first-release-date` est parfois une date inventée** (le 1er janvier) : celle de l'édition en ligne est la bonne.
- **Il manque de gros albums**, et ses numéros Apple Music viennent d'une boutique au hasard : ne s'en servir que pour reconnaître un disque, jamais pour un lien.
- **La réédition est rangée avec l'original**, et chaque édition a son titre : « EXODUS » contient « LOVE ME RIGHT », « XOXO » porte la mention `repackage`. On lit donc les éditions, pas la fiche commune ; deux titres sortis le même jour sont une traduction.

### Sorties et pages comeback (2026-12-30, 2027-01-02)

`lib/scrapers/release-pages.ts`, table `release_pages`, robot `comeback-pages` deux fois par jour, la nuit juste après celui des solistes : une page créée ce soir a ses disques ce soir. Il lit toutes les pages « {année} releases » de Kpop Wiki (1 823 pour 2026, une quarantaine de demandes, quinze secondes). Il fait entrer au calendrier celles qui n'y sont pas (`kpop-wiki/releases.ts`), puis complète chacune :

- **La moitié des pages du wiki naissent le jour de la sortie, ou après.** Un robot qui ne prend que l'avenir ne voit donc jamais un single surprise. Ici, pas de fenêtre : ce qui manque entre, passé compris, 300 par passage, les plus récentes d'abord.
- **« Infobox song » n'est pas une sortie** : chaque titre d'un album a sa page, au jour de l'album. HEART OF WOMAN en a treize, et « Heavy Serenade », la chanson, prenait la place de l'EP de NMIXX. `parseReleasePage` les écarte.
- **Ni remix, ni version anglaise, ni bande originale, ni concert** : `isVariant`, au titre ou au champ `type` de la fiche.
- **Dans le doute, rien** : si l'une de nos sorties, à trois jours près, n'a pas trouvé sa page, c'est peut-être celle-là.
- **À qui** : l'artiste, sinon le groupe du membre (« Hyunjin – Dang », chez Stray Kids), s'il en fait encore partie. « Ace (VAV) » n'est pas A.C.E : un groupe entre parenthèses doit être un des siens. Sans parenthèse (« Renjun », « Felix »), c'est `members.wiki_page`, la page que cite son groupe, relevée chaque jour par le robot des membres : « E.Ji » seul n'est pas celle de Triple iz.
- **L'heure n'y est jamais** : `tentative`, à minuit. Si le wiki change le jour d'une sortie qu'il nous a donnée, on suit.

- **Très régulières** : 483 albums sur 487 ont leur liste de titres, et la phrase « with "X" serving as the album's title track » donne le morceau principal. Une ligne sur mille a un guillemet oublié.
- **Le rapprochement** (`release-match.ts`) : même adresse, sinon même artiste à trois jours près et même numéro Apple Music ou même nom, sinon la seule sortie de cet artiste ce jour-là. Mesuré sur les 316 sorties de 2026 : 294 avant la dernière règle, sans erreur.
- **Le jour de chaque vidéo** vient de YouTube, 50 par demande : 38 unités pour tout. Une vidéo sans jour a été retirée, on ne la garde pas.
- **« BEGRITZ debut »** prend le vrai nom de sa première sortie au passage.
- **Licence** : CC BY-SA 3.0, avec un lien vers la page du wiki sur chaque page comeback.

### Spotify : des liens et son lecteur, rien d'autre (2026-12-27)

Ses conditions du 7 janvier 2027 interdisent de garder ses données (images et numéros compris) et de les relever par robot. Le contrat `spotify-links-only` refuse son API et ses images dans le code.

- **Ce qui reste permis** : un lien, une recherche, et le lecteur intégré (`open.spotify.com/embed/…`). Celui d'un artiste montre sa photo et ses titres du moment, à jour tout seul, sans rien chez nous.
- **Une page manque ?** L'ajouter sur musicbrainz.org : le robot la prend dans la semaine. En attendant, une loupe ouvre la recherche.
- **Kpop Wiki en note aussi** (`kpop-wiki/disc-pages.ts`, table `wiki_discs`, avec le robot Liens d'écoute) : 2 192 pages lues en une quarantaine de demandes, souvent avec le numéro Apple Music à côté. Il ne fait que boucher les trous : pour ITZY, il garde les pages d'avant un changement d'agence. Une adresse morte s'ajoute à la main dans `GONE` : une sur 151 le 2026-12-29.
- **Essayés et écartés le 2026-12-28** : Wikidata (27 pages de plus sur 1 500), ListenBrainz (un single sur trois, vers le morceau et non le disque), Odesli (son `robots.txt` refuse), et l'API de Spotify au moment du clic (compte Premium, et environ 140 demandes par jour).

### Enrichissement MusicBrainz du dossier (2026-07-17)

`createFromPayload` appelle `fetchMbEnrichment` (best-effort) : réseaux/streaming officiels (13 clés `LinksBar` par domaine) + membres/birthdays. **Noms membres MB en hangul → romanisé dans `sort-name`** ; match strict score ≥ 90. Détails et pièges : [[reference_musicbrainz_enrichment]].

### Extraction fiable des membres depuis fandom (piège R11)

Quand l'infobox n'a pas de champ `current`/`members` exploitable (BADVILLAIN : champ vide, membres en table ; ARrC : que `former`, groupe dissous ; page au mauvais titre : « Nowadays » → réel « NOWZ ») : extraire les liens `[[Nom (GROUPE)]]` **ne suffit pas** — le suffixe désambiguïsateur `(GROUPE)` capte AUSSI les **pages de titres/singles** (« Thriller (BADVILLAIN) », « Ignition (NOWZ) » sont des chansons). **Classer chaque candidat person-vs-song par les marqueurs de son infobox** (`birthday`/`birth_name`/`position`/`height` = personne ; `released`/`length`/`producer` = chanson) AVANT d'insérer. Insert via la forme `createFromPayload` (`group_id`, `stage_name` sans `(…)`, `status`, `slug=${groupSlug}-${slugify(name)}`), idempotent par `(group_id, stage_name)`.

### Fallback Google search

Pour artistes très obscurs où YouTube search ranke mal : Google `"${artist} Official Music Video" site:youtube.com`. Récupérer un videoId. oembed pour identifier la chaîne. Vérifier par recherche `q="${artist}"` sur cette chaîne.

### Sources tierces (autorité)

- **MusicBrainz** : a souvent un lien YouTube structuré pour les artistes mainstream. Pas garanti pour le K-pop.
- **Wikipedia** : section "External links" ou infobox.
- **kpopnet.json** ([CC0 dataset bootstrap](https://github.com/kpopnet/kpopnet.json)) : peut contenir des liens chaîne.

---

## 5. Diagnostic — SQL queries de référence

À garder sous la main pour inspecter l'état :

```sql
-- Distribution des types
SELECT type, count(*) AS n FROM events GROUP BY type ORDER BY n DESC;

-- Sources YT actives + dernier scrape
SELECT s.name, g.slug AS group_slug, s.url, s.last_scraped_at
FROM sources s LEFT JOIN groups g ON g.id = s.group_id
WHERE s.type = 'youtube_api'
ORDER BY g.slug, s.name;

-- MVs réels en prod (post-fix derivatives)
SELECT slug, title, source_url
FROM events
WHERE type = 'mv'
ORDER BY start_at DESC
LIMIT 20;

-- Events ingérés sur la dernière fenêtre (utile post-scrape)
SELECT e.type, e.title, g.slug AS group_slug, s.name AS source_name
FROM events e
JOIN groups g ON g.id = e.group_id
LEFT JOIN sources s ON s.id = e.source_id
WHERE e.created_at > now() - interval '15 minutes'
ORDER BY e.created_at DESC;

-- Détection des entités HTML résiduelles (devrait toujours renvoyer 0)
SELECT count(*) FROM events
WHERE title LIKE '%&#%' OR title LIKE '%&amp;%'
   OR description LIKE '%&#%' OR description LIKE '%&amp;%';
```

---

## 6. Triggers et cron

- **Planification : `vercel.json`** depuis le 2026-12-23 (heures UTC, à n'importe quelle minute de l'heure sur Hobby ; 100 tâches, une fois par jour chacune). Vercel envoie `Authorization: Bearer $CRON_SECRET`. `.github/workflows/crons.yml` ne garde que `monitor` et le lancement à la main. **Pourquoi** : GitHub ne garantit pas l'heure — 11 h de retard moyen en décembre 2026, jusqu'à 23 h ; les rappels « jour J » partaient le lendemain.
- **Lancer une tâche** : `/admin/robots`, bouton « Lancer ». Sinon GitHub → Actions → Scheduled scrapers → Run workflow.
- **Observabilité** : chaque run de scraping écrit une ligne dans `scrape_log` (`source`, `status` ok/partial/error, `error_msg`, `details` jsonb avec les counts) via `src/lib/scrapers/scrape-log.ts`. Contrat d'échec : **HTTP 500 quand le run est inexploitable** (0 source/page/lineup OK) pour que le run ressorte en échec dans GitHub Actions (le step curl vérifie le code HTTP) ; `partial` (200) = sources en échec partiel, fallbacks utilisés, ou « pages 200 mais 0 entrée parsée » (signature d'un changement de markup). `last_scraped_at` n'est rafraîchi qu'en cas de récolte réelle.
- **Diagnostic rapide** : `select source, status, error_msg, started_at from scrape_log order by started_at desc limit 10;`
- **Trigger manuel** :

  ```bash
  curl -H "Authorization: Bearer $CRON_SECRET" https://kstage.vercel.app/api/cron/scrape-youtube
  ```

  Réponse JSON `{ok:true, results:{<source_id>:{inserted,skipped}|{error}}}`.

- **Boucle dev local** : pas d'endpoint, lancer `scrapeGroup` directement depuis un script ad-hoc avec un client `service_role`.

---

## 7. Limites connues

- **Jung Kook, Jimin** : leurs clips ne sont que sur HYBE LABELS. Le passage quotidien lit les plus récents, la relecture complète tournante rattrape les autres.
- **Même clip sur deux chaînes** : dédoublonné par le titre et la date (§3.9), pas par le numéro de vidéo, qui diffère.
- **Playlist trop grosse** (1theK) : `scripts/backfill-mv-search.ts <groupe> <chaîne>`, §2.

---

## 8. Versions de MV (`mv_kind` + `member_id`)

Système introduit par migration `0010_mv_versions.sql` (PR-B `feat/mv-versions-and-filtering`). Chaque event `type='mv'` est classifié par `mv_kind`. Les autres types ont `mv_kind=NULL` (default).

### Enum `mv_kind`

| Valeur          | Sémantique                              | Exemples de titres                                                                                           |
| --------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `main`          | Clip principal officiel                 | `aespa 'Whiplash' Official MV`, `(G)I-DLE 'Klaxon' Official Music Video`                                     |
| `performance`   | Performance / Special Video, Dance ver. | `'Armageddon' MV (Performance Ver.)`, `'Painting' Special Video`, même si la chanson n'a pas de MV           |
| `member`        | Version centrée sur un membre           | `ILLIT 'It's Me' Official MV (MOKA ver.)`, `(WONHEE ver.)` — `member_id` renseigné                           |
| `other_version` | English / Remake / sub-unit / etc.      | `'Life's Too Short (English Ver.)' MV`, `'Better Things' MV (æ-aespa Ver.)`, `'(2024 aespa Remake Ver.)' MV` |

**Un clip est un vrai MV, point** (décision Rudy 2026-12-24, revient sur celle du 2026-08-21). `isSecondaryVideo` écarte « Performance Video », « Special Video/Clip », « Dance ver. » et « Visualizer », à l'arrivée puis chaque jour dans `reconcileMainMvs`. « Special MV », « Self MV » et « Selfie MV » restent des clips.

### Algorithme de détection

Implémenté dans `src/lib/scrapers/mv-version.ts:detectMvVersion(title, members)` :

1. Cherche dans le titre la **dernière paire de parens flat (non-nested)** contenant `Ver.` ou `ver` (case-sensitive sur le `[Vv]`). Si rien → `main`, sauf le solo d'un membre **qui a sa propre page** (« HYOJUNG (OH MY GIRL) ») → `member` : il y est déjà. Sans page à lui, son clip reste `main`, sinon personne ne le verrait. L'image du groupe, elle, écarte tous les solos (`isOwnClip`).
2. Strip `Ver.`/`ver` du contenu pour obtenir le **descripteur**. Vide → `other_version`.
3. Si descripteur ∈ {`performance`, `dance`, `choreography`, `choreo`} (case-insensitive) → `performance`.
4. Sinon, compare le descripteur normalisé (Unicode-aware, lowercase, strip non-alphanum) à chaque `stage_name` du groupe par **égalité stricte**. Match → `member` + `memberId`.
5. Sinon → `other_version`.

L'égalité stricte (pas `includes`) évite que "moka choreography ver." matche Moka quand c'est en réalité une Performance. L'ordre des règles (Performance d'abord) couvre les ambiguïtés.

### Matrice de visibilité par surface

Configurée dans `src/lib/events/queries.ts` :

| Surface                                                                     | Filtre `mv_kind`                                                |
| --------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `/` (Upcoming), `/calendar`, `/my`, `/mvs` global, sidebar Recent comebacks | `main` uniquement (les non-MV passent via `OR mv_kind IS NULL`) |
| `/groups/[slug]` section MVs                                                | `main` (depuis le 2026-12-23 : une chanson, une vignette)       |
| `/groups/[slug]` bloc « Performance videos »                                | `performance` dont la chanson n'a pas de `main`                 |
| `/mv/[slug]` bloc « Other versions »                                        | `main` + `performance` + `other_version` de la même chanson     |
| `/artists/[slug]` (PR-C futur) via `getMemberMvs(memberId)`                 | tout MV où `member_id` = membre courant                         |

### Invariant DB

CHECK constraint `events_member_id_implies_member_kind` : `member_id IS NULL OR mv_kind = 'member'`. Empêche d'INSERT un member_id avec une autre kind. Le cas inverse (kind='member' + member_id=NULL) reste autorisé pour gérer la `ON DELETE SET NULL` quand un membre est retiré du roster.

### Audit récurrent

```sql
-- Distribution des kinds (sanity check après chaque scrape majeur)
SELECT mv_kind, count(*) FROM events WHERE type='mv' GROUP BY mv_kind ORDER BY count(*) DESC;

-- MVs récemment scrapés et leur classification
SELECT slug, title, mv_kind, member_id FROM events
WHERE type='mv' AND created_at > now() - interval '1 day'
ORDER BY created_at DESC;

-- Versions qui sont sorties en 'other_version' — auditer périodiquement pour
-- voir si des markers (ex: "Bilingual Ver.") méritent d'être ajoutés à la
-- detection comme un nouveau kind.
SELECT title FROM events
WHERE type='mv' AND mv_kind='other_version'
ORDER BY start_at DESC LIMIT 20;
```

---

## 9. Music shows hebdomadaires (livré 2026-05-29)

Étape 7 du MVP enfin clos. Architecture multi-source avec primary `liveshowupdates.carrd.co` (fan-aggregator) + 5 fallbacks officiels par broadcaster.

### Créneaux habituels (heure de Séoul)

| Émission      | Jour     | Heure | Chaîne    |
| ------------- | -------- | ----- | --------- |
| The Show      | mardi    | 18:00 | SBS Fun-E |
| Show Champion | mercredi | 17:00 | MBC M     |
| M Countdown   | jeudi    | 18:00 | Mnet      |
| Music Bank    | vendredi | 17:15 | KBS 2TV   |
| Music Core    | samedi   | 15:20 | MBC       |
| Inkigayo      | dimanche | 15:20 | SBS       |

Un seul endroit : `SHOW_DESCRIPTORS`. Ce n'est qu'une habitude : Music Core a commencé à 14 h 35 le 19 septembre 2026, à 15 h 05 le 20 juin, et Inkigayo bouge jusqu'à un quart d'heure d'une semaine à l'autre.

### Une émission a-t-elle lieu, et à quelle heure ? (2027-01-01)

Le calendrier suppose une émission par semaine. Trois sources le corrigent, à chaque passage de `scrape-music-shows` et d'`aired-shows`.

- **La grille de MBC** (`broadcast-grid.ts`), pour Music Core et Show Champion. `control.imbc.com/Schedule/TV?sDate=AAAAMMJJ&sType=ALL` et `…/MBCPlus?sDate=…&sType=P_music` rendent du JSON, sans clé ni `robots.txt`, une dizaine de jours à l'avance. Présente : l'épisode est confirmé, à son heure. Absente : il est annulé, avec son programme. **Pendant ses pauses, Show Champion se rediffuse à la même heure** : un numéro déjà passé (« 쇼 챔피언 619회 ») n'est pas une émission. MBC réserve ses droits sur sa grille : on n'en garde que ce fait, avec le lien. MBC M n'affiche qu'un mois en arrière.
- **Wikipedia** (`parseOffAirDays`) : une semaine sans émission porte `{{n/a}}` à la place du numéro. La pause de M Countdown, neuf jeudis, y était dès le 29 octobre 2026.
- **La rubrique « NOTICES » du carrd** (`parseNotices`) : la seule à prévenir pour Music Bank. Texte libre, avec des fautes : une date qui ne tombe pas le bon jour est ignorée, une date de reprise aussi.

La grille et les avis de SBS font foi. Wikipedia et le carrd cèdent devant un programme daté. Sans rien de tout cela la veille au soir, le calendrier dit « À confirmer ».

**Pas de grille pour les autres** : KBS et SBS refusent les robots, Mnet n'en publie pas de lisible.

### Architecture aggregator

`src/lib/scrapers/music-shows/aggregator.ts:aggregateLineups()` :

1. Tente `liveShowUpdatesSource` (primary) — 1 fetch couvre les 6 shows.
2. Pour chaque show NON couvert par primary, tente le fallback officiel.
3. Catch erreurs par source — un fallback qui échoue n'arrête pas les autres.

Renvoie `AggregateResult { lineups, primaryOk, fallbacksUsed, errors }`.

### Sources scrapables validées (Jina reader proxy)

| Show                          | Source URL                                   | Pattern                                                                                                                                                                                                                      |
| ----------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **All 6 (primary)**           | `liveshowupdates.carrd.co`                   | Sections `## ✧*̥˚ {SHOW} *̥˚✧` + `Episode: N` + lineup `Artist1 / Artist2 / …`                                                                                                                                                 |
| Show Champion                 | `m.imbc.com/program/1003864100000100000`     | Bloc `**NNN**회 Show Champion (쇼 챔피언) - HEADLINERS 등 [FULL_LIST] YYYY.MM.DD` ; parser anchored sur `**NNN**회` (le titre apparaît aussi dans l'alt-text image) ; split sur `등` → liste complète ou fallback headliners |
| **Show Champion (la veille)** | `m.mbcplus.com/web/program/contentList.do`   | Un message par épisode : `NNN회(MMDD) 생방송 출연진` (programme) ou `하이라이트 방송` (best of). Lecture directe, sans Jina : l'identifiant du message est dans un `onclick`.                                                |
| M Countdown                   | `mnetplus.world/.../lineup`                  | Blocs `![Image N]` + ligne artiste séquentiels                                                                                                                                                                               |
| Music Bank                    | `program.kbs.co.kr/.../musicbank`            | Marker `<<뮤직뱅크 X월 Y일 출연자>>` + comma list ; date `오늘 방송 YYYY.MM.DD`                                                                                                                                              |
| Music Core                    | `playvod.imbc.com/Templete/PreView`          | Italique `_artist . artist . …_` + `[NNN회]YYYY-MM-DD`                                                                                                                                                                       |
| Inkigayo                      | `programs.sbs.co.kr/enter/gayo/boards/54772` | 2-level scrape (board → post `# NNNN 회 인기가요 출연자 #` + comma list)                                                                                                                                                     |

Helper partagé pour les 2-level SBS : `src/lib/scrapers/music-shows/sources/sbs-board.ts`.

### Cron

Cron `/api/cron/scrape-music-shows` 2×/jour (01:00 + 13:00 UTC = 10:00 + 22:00 KST). Catche les lineups posted night-before (weekday) + 2-3 jours en avance (weekend).

**Horaires des 6 crons — logique complète (retunés R5, 2026-07-13, référence Paris été = UTC+2)** :

| Cron               | UTC   | Pourquoi cette heure                                                                                                                                                                                                                                                                                            |
| ------------------ | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| scrape-comebacks   | 03:30 | Nuit calme ; comebacks = futur (fraîcheur peu sensible) ; alimente digest/notify du matin. Étage debuts fandom indifférent à l'heure.                                                                                                                                                                           |
| refresh-images     | 04:00 | Nuit calme ; 3 units YouTube seulement (peu importe le quota).                                                                                                                                                                                                                                                  |
| send-digest        | 05:45 | = 07:45 Paris : le récap du jour au petit-déjeuner, AVANT les music shows de l'après-midi KST (15-18h KST = 08-11h Paris). Avant : 10:00 Paris, trop tard.                                                                                                                                                      |
| notify-comebacks   | 08:30 | = 10:30 Paris : rappel ~30 min AVANT le créneau de sortie dominant (18:00 KST = 11:00 Paris). Avant : il partait à 11:00 pile, en même temps que la sortie.                                                                                                                                                     |
| scrape-youtube     | 10:00 | = 19:00 KST : 1 h après le créneau de sortie 18:00 KST → un MV du jour est en base le jour même (avant : 03:00 UTC = 12:00 KST, il attendait 18 h). Aussi APRÈS le reset quota (07:00 UTC = minuit PT) → journée fraîche. Les premieres programmées sont captées en avance de toute façon (scheduledStartTime). |
| scrape-music-shows | 13:00 | = 22:00 KST : après la publication « night before » du carrd, et les stages du jour (diffusés 15-18h KST) sont déjà uploadés → liés le soir même.                                                                                                                                                               |

Idempotence via unique constraint `events (group_id, type, start_at, source_url)`. `source_url` = URL primary carrd même quand un fallback a fourni les données — la stabilité de la clé prime sur la traçabilité.

### Stage links — enrichissement YouTube des events music_show (livré 2026-07-03)

Phase 2 du cron `scrape-music-shows` : après l'upsert des lineups, `src/lib/scrapers/music-shows/stage-links.ts:enrichStageLinks()` relie chaque event music_show à la **vidéo YouTube du stage** (performance individuelle du groupe) et met à jour `source_url` + `image_url`. Décision produit : la bannière d'un music show clique vers le stage, jamais vers le carrd.

**Chaînes officielles vérifiées** (`STAGE_CHANNELS`, handles confirmés via API `forHandle` — ne jamais deviner) :

| Show          | Chaîne YouTube |
| ------------- | -------------- |
| Music Bank    | `@KBSKpop`     |
| Music Core    | `@MBCkpop`     |
| Inkigayo      | `@sbskpop`     |
| M Countdown   | `@Mnet`        |
| Show Champion | `@ALLTHEKPOP`  |
| The Show      | `@thekpop`     |

**Pipeline** :

1. **Events candidats** : music_show des 10 derniers jours dont `source_url` est NULL ou non-YouTube. ⚠️ Piège SQL : `NOT ILIKE` exclut les NULL → `.or('source_url.is.null,source_url.not.ilike.%youtube.com%')`.
2. **Uploads récents** de la chaîne du show (pipeline playlistItems partagé avec le scraper MV).
3. **Matching** : marker du show dans le titre (`STAGE_TITLE_MARKERS`) + `matchesGroup()` (strip hashtags + fallback hashtag-exact-normalisé) + fenêtre `[H−12h, H+4j]` autour du créneau de diffusion.
4. **Scoring** (`rankStageCandidates`, seuil `MIN_STAGE_SCORE = 1`) : `방송`/`EP`/`무대` +2, pattern « Song - Group » +1, **multi-artiste −3** (segments variety type « M-Z »), `#shorts` −5.
5. **Validation durée** : `videos.list` (contentDetails) → **≥ 60 s** obligatoire. Élimine les Shorts/clips caption qui passent le scoring.

**Faux positifs traversés** (chacun devenu un test unitaire, 8 tests dans `stage-links.test.ts`) : run 1 = Shorts « caption clip » Mnet (fix : scoring + durée) ; run 2 = segment variety multi-artistes « M-Z » (fix : pénalité multi-artiste). Premier run réel propre : **24/40 events liés**, tous vérifiés via oembed.

**Quota** : ~16 unités YouTube API par run (6 chaînes × ~2 appels + videos.list batché) — négligeable vs les 10 000/jour.

### Limite de couverture temporelle — semaine courante seulement (vérifié 2026-06-15, P0.8)

**Constat** : la couverture music-shows ne dépasse jamais la **semaine de diffusion en cours** (~ jusqu'à 7 j). Ce n'est **pas un bug parser** — c'est structurel aux sources :

- Le carrd ET les broadcasters officiels ne publient les **lineups** que tardivement (la veille en semaine, 2-3 j avant le week-end). Aucune source ne liste plusieurs semaines à l'avance.
- Entre deux cycles, le carrd affiche encore la semaine **passée** avec des lineups placeholder « ~ » (vérifié : sections datées 06/02→06/11 le 15/06, lineups vides). `r.jina.ai` peut en plus servir une version **cachée/périmée** — toujours croiser avec l'état prod, pas la fetch Jina seule.
- État prod au 15/06 : **6 events music_show futurs**, dernier à +4 j (19/06) = le reste de la semaine. Conforme à l'attente.

**Impact « ta semaine k-pop »** : la feature est satisfaite pour la semaine en cours, jamais au-delà. Le parser capte déjà tout ce que les sources exposent — rien à corriger côté parsing.

**Piste d'amélioration (non implémentée, décision produit requise)** : générer des **slots récurrents synthétiques** à partir du planning hebdo fixe (table §9 : show → jour + heure KST), comme les anniversaires, pour que le calendrier affiche toujours les 6 shows de la semaine — enrichis du lineup quand une source le poste. Nécessite une dédup vs les events scrapés (même `start_at`/épisode) et tranche un choix produit (afficher un show sans lineup encore connu). Cf. BACKLOG.

### M Countdown : le programme de la semaine passée (corrigé 2026-12-24)

La page Mnet **n'a pas de date** et garde l'ancien programme jusqu'au mercredi. On le reportait sur le jeudi suivant ; quand l'épisode suivant était un spécial, rien ne venait jamais le corriger. `leftover.ts` : si 80 % des artistes lus étaient déjà dans l'épisode précédent, on n'écrit rien (`scrape_log.details.leftovers`). Toute nouvelle source sans date doit poser `undated: true`. Une source datée dont la date ne se lit plus **échoue** : elle ne prend jamais « le prochain créneau » (Music Core du 2 janvier 2027). Et tout programme identique à l'épisode d'avant est écarté, daté ou non.

**Jina protège les signes du Markdown** depuis le 29 décembre 2026 (« \\[975회\\] », « &lt;&lt; »). `fetchViaJina` remet le texte en clair ; rien d'autre n'appelle Jina.

### Best of et spéciaux

- `show_episodes.best_of` : d'anciens passages, rien à attendre. Posé par le tableau de Show Champion, ou par `aired-shows` quand un épisode n'a aucune vidéo trois jours après.
- Un spécial peut passer un autre jour (M Countdown « PLAY FESTA », un mercredi et un jeudi). La date d'un titre qui porte un numéro d'épisode est acceptée hors créneau.
- Un spécial n'a pas de gagnant : `/shows` le dit sept jours après, le temps que Wikipedia soit à jour.

### Méthodologie de re-vérification de sources

Quand une source change ou tombe :

1. Capturer une fixture fraîche via `curl -s "https://r.jina.ai/<url>" -o __fixtures__/<source>-<date>.txt`.
2. Inspecter le format (grep + sed).
3. Adapter le parser ; vérifier que tous les tests fixture passent avant push.

Cf. [[reference-jina-reader-universal-proxy]] memory.

### Sources écartées

- `kpopofficial.com` : pas de section music shows
- `kpopping.com/calendar/music-shows` : agenda events, pas de lineups
- `kprofiles.com` : HTTP 451
- `reddit.com/r/kpop/wiki/...` : 403 anti-bot
- `youtube.com/@SBSKPOP/posts` : marketing seulement
- `youtube.com/@thekpop/posts` : posts "Ep.X LINE UP" sans détail
- Twitter `@MnetMcountdown` etc. : verbatim accessible mais X API payant

---

## 10. Comebacks et concerts annoncés — 3 sources

Le **futur** du calendrier (releases datées annoncées) reposait à 100 % sur `kpopofficial.com` — un seul site, un seul point de défaillance. On a ajouté une **2ᵉ source au failure mode différent** : la page Wikipedia EN « {year} in South Korean music ».

### Architecture

- Le cron `/api/cron/scrape-comebacks` lance **les deux** sources, échecs indépendants (une qui tombe n'empêche pas l'autre), chacune avec sa ligne `scrape_log`. 500 (= cron rouge dans Vercel) **uniquement si la primaire kpopofficial est inexploitable** ; un échec Wikipedia est tracé sans casser le run.
- Cœur partagé `src/lib/scrapers/comeback-ingest.ts` : `matchGroups` (réutilisé) + `ingestComebacks` (insert idempotent `type='release'`). kpopofficial et Wikipedia produisent tous deux des `ParsedComeback[]` et passent par lui.
- **Dédup cross-source** (`ingestComebacks` opt `crossSourceDedupeDays: 3`) : avant d'insérer, on skippe s'il existe déjà une `release` pour ce groupe à ±3 j provenant d'une **autre** `source_id`. → la 2ᵉ source ne **comble que les trous** (kpopofficial mort, ou horizon au-delà de sa fenêtre 2 mois), jamais ne duplique. Le filtre porte sur `source_id`, donc une même source garde ses entrées multiples.

### Source Wikipedia (`src/lib/scrapers/wikipedia-releases.ts`)

- **Wikitext brut** via `?action=raw` (pas de HTML rendu, pas d'anti-bot). Structure stable : sous-sections `====Mois====` → wikitable `Date | Album | Artist(s) | Ref`. Parser tolérant : carry du jour sur `rowspan`, alias `[[Cible|Alias]]`, `{{ill|Nom|…}}`, titres `''italic''`, section `===TBA===` (dates inconnues) ignorée, table « Awards » discriminée par son header.
- **Futur seulement** : on n'insère que `start_at >= now` (le passé 2026 est couvert par le scraper YouTube). `source_url` synthétique unique `…2026_in_South_Korean_music#YYYY-MM-DD_<album-slug>` (clic → la page).
- Tests : `wikipedia-releases.test.ts` contre une **fixture wikitext réelle** (`__fixtures__/wikipedia-2026-in-skm.txt`).
- **Vérifié 2026-06-15** : parsed=186, future=13, matched=4, inserted=0 (les 4 matches déjà couverts par kpopofficial → dédup OK, 0 doublon). Le mécanisme est live ; la valeur se réalise quand kpopofficial rate/meurt.

### Limites assumées

- Couvre albums/EP, pas chaque single/MV. Ne prend que le **1ᵉʳ artiste** d'une ligne multi-artistes (corroboration, pas exhaustivité). Rollover d'année : le scraper cible automatiquement la page de l'année courante (`now.getUTCFullYear()`).

### Candidats écartés (scout 2026-06-15)

- **Reddit r/kpop** (wiki/JSON/threads) : 403 anti-bot partout, même via Jina → `dead`.
- **kpopschedule.com/upcoming** : vivant + structuré mais **JS-only** (nécessite Jina/headless) et faible volume (6 entrées) → `viable` mais non retenu (dépendance lourde pour peu de gain ; à reconsidérer si besoin d'une 3ᵉ source).
- **MusicBrainz** : surtout des releases _passées_, peu de futur annoncé fiable.

### 3ᵉ source : Kpop Wiki (2026-12-23)

`src/lib/scrapers/kpop-wiki/` lit kpop.fandom.com par son API publique (`api.php`), jusqu'à 50 pages complètes par requête. Licence CC BY-SA : **le crédit et le lien sont obligatoires** : une fois en bas de page (`DateCredit`), et vers la page de l'événement quand on n'a pas mieux (`lib/events/source.ts`).

- **Sorties** : « Category:{année} releases », lue par le robot des pages comeback (voir plus haut).
- **Concerts** (`concerts.ts`) : « Category:{année} concerts », tableau Date / City / Country / Venue. Les soirs consécutifs dans la même salle font un seul event (`start_at` → `end_at`). `syncConcerts` aligne la base sur le wiki : ajoute, corrige la salle, masque ce qui a disparu. **Rien n'est masqué si une lecture échoue.**
- **Date pure** : un concert est rangé à minuit KST et relu en KST (`eventZone`), quel que soit le fuseau du lecteur.
- **Reconnaître l'artiste** : le lien du wiki porte le titre de sa page, et nous le gardons (`groups.wiki_page`). C'est la première chose comparée (`matchGroups`). « Evan (born 2001) » et « Wonho (singer) » ne nomment pas un groupe entre parenthèses. Les tournées à venir qui ne sont à personne sortent dans `scrape_log` (`strangers`).
- **Où ils s'affichent** : `/concerts`, `/concerts/[pays]`, calendrier, page groupe. Jamais dans l'accueil, le digest, ni le flux iCal : une tournée aligne 25 dates, elle noierait le reste.
- **Mesuré le 23/12/2026** sur les vraies pages : 35 sorties futures et 218 dates de concert dans 30 pays, pour nos groupes.
- **User-agent honnête** (`KStageBot`). Si Fandom le refuse depuis Vercel, le 403 apparaît dans `scrape_log` (`kpop_wiki*`).

Dans le cron, chaque renfort passe par `runBackupSource` : ajouter une source = un parser, une ligne dans `sources`, un appel.

### Séparations, pauses, départs, arrivées, noms (2026-12-25)

`kpop-wiki/group-status.ts`, chaque jour à la fin du cron `scrape-comebacks` (`scrape_log.source = group_status`). `fetchLeads` lit 50 pages par requête : la fiche et les catégories, soit une vingtaine de requêtes pour tous les groupes.

- **Trouver la page** : `Nom`, `NOM`, `Nom (group)`, puis les liens d'une page d'homonymie. `isSameGroup` tranche : même date de débuts à 45 jours près, ou la moitié des membres. Le nom seul ne suffit pas : deux VVS se sont séparés en 2026.
- **Séparé** : champ `disbanded`, sinon la catégorie « 2025 disbandments ». Une année seule devient le 31 décembre, jamais une date future. Reformé (`reformations`, années « 2023; 2026 », « present ») : en activité.
- **En pause** : « hiatus » ou « inactive » dans `years`. Ce n'est PAS un silence : douze mois sans sortie s'affichent « Rien depuis 2025 ».
- **Annoncé mais pas fini** : KARD a annoncé sa fin pour après sa tournée. Le wiki attend, nous aussi.
- **Membres** : `former` d'un groupe en activité = parti. À la séparation, tous y passent, et la page garde son line-up. Le lien `[[JAYN (singer)|Junghoon]]` porte deux noms, l'actuel et celui d'alors.
- **Arrivées** : seulement si tous nos membres sont reconnus. Sinon « Joohoney » entrerait à côté de Jooheon. Les noms non reconnus sont comptés dans le résumé du robot (« membres à rapprocher »).
- **Nom changé** : champ `formerly`, hors « pre-debut ». Le nouveau nom remplace l'ancien, qui devient un alias. L'adresse de la page ne change pas.
- **Agence et fandom** (`kpop-wiki/profile.ts`), solistes compris : les champs `label`, `agency` et `fandom` gardent tout l'historique, daté, parfois par pays (« '''KR:''' », « (Japan; 2022–present) »). On garde ce qui est en cours et coréen ; un lien vers Wikipédia est presque toujours un distributeur étranger. Toutes les agences finies : il n'en a plus. Fiche illisible : on garde la nôtre.
- **Comptes officiels** (champ `sns`, `kpop-wiki/about.ts`) : Instagram, X, TikTok, YouTube, Facebook, Weverse, SoundCloud. Ceux qui manquent sont ajoutés ; le japonais laisse sa place à l'international ; les autres ne bougent que le jour où l'agence change, ou si TikTok ou SoundCloud dit que le compte n'existe plus (oEmbed, public). Le wiki se trompe aussi : sur dix désaccords chez TikTok, quatre fois. Instagram, X et Facebook ne disent rien à un robot : à vérifier à la main, dans un navigateur, le titre de la page suffit.
- **Fiche de chaque membre** : son vrai nom et ses comptes, lus sur sa page quand on y cherche sa date de naissance (une fois par semaine, ou tout de suite s'il en manque). On ne fait qu'ajouter, et seulement pour qui est encore dans son groupe.
- **Date de débuts** : jamais remplacée, mais signalée quand elle diffère de plus d'un jour de toutes celles du wiki (contrôle `disputed_debuts`).

### Où écouter une sortie : Apple Music (2026-12-25)

`scrapers/apple-music.ts`, chaque jour à 12 h UTC (cron `listen-links`, `scrape_log.source = apple_music`), pour les disques sortis depuis moins de 45 jours.

- **L'API de recherche d'iTunes** : publique, sans clé, 20 demandes par minute. Son `robots.txt` ferme `/search` aux moteurs, mais Apple documente cette adresse pour les sites. On la consulte une fois par disque, pas pour l'explorer.
- **Reconnaître le disque** : le nom ET la date, à 3 jours près. « Atmos - The 6th Mini Album - EP » porte trois noms possibles. Artiste écrit en coréen (« 하슬 ») : titre exact et jour exact à la place. Titre traduit (« 겁쟁이 » → « Coward ») : même artiste, même jour.
- **Deux boutiques, deux numéros** : `apple_music_id` (Japon) et `apple_music_world_id` (États-Unis, valable partout ailleurs). 42 % des disques n'ont pas le même. Le lien suit le pays du visiteur (`listenLinks`).
- **« & », « / » et « x » entre deux noms ne donnent aucune réponse** : retirés. Rien trouvé : seconde recherche dans la discographie, et on prend son seul disque de la semaine, s'il est sorti ce jour-là.
- **Spotify** : un lien vers sa recherche, sans API (`lib/events/listen.ts`).
- **album.link** (Odesli), écarté : ni Spotify ni YouTube Music sur les sorties coréennes.

### Les concerts ajoutés à la main (2026-12-26)

Kpop Wiki ne connaît pas toutes les tournées. Un concert ajouté à la main n'a **pas de `source_id`**, commence à minuit en Corée, et s'intitule « Ville — Tournée ». Le robot ne le touche pas, sauf si le wiki annonce le même artiste le même soir : il le masque et reprend son lien de billets.

**Retrouver ce qui manque** (33 dates le 2027-01-01) : comparer à des listes tenues par d'autres, puis confirmer sur la page officielle. Celle d'AsiaWorld-Expo (`asiaworld-expo.com/en-us/whats-on/upcoming-events/`) donne toute la K-pop à Hong Kong ; `biasontour.com/concerts` et `kpopconcertseurope.com/concerts` couvrent l'Occident. Prendre la tournée entière, pas une seule ville.

### Les concerts en Corée : KOPIS (2026-12-28)

`scrapers/kopis/`, chaque jour dans le cron `scrape-comebacks`, après le wiki (`scrape_log.source = kopis`). Clé gratuite de Rudy, `KOPIS_API_KEY`, une par personne.

- **Le registre public des spectacles**, rempli par les billetteries. La liste (`/pblprfr`, genre `CCCD`, 31 jours par demande), puis le détail des seuls concerts où un de nos noms apparaît : la salle, la distribution, les billetteries.
- **Pas de champ « artiste »**, seulement un titre libre. Le nom doit être à la place de l'artiste (« ATEEZ WORLD TOUR: … », « LUCY & N.Flying »), ou la distribution doit le confirmer. « HIGHLIGHT Ⅴ » est un concert de Touched. Le reste sort en « nom à vérifier » et ne se publie jamais.
- **La distribution donne les vrais noms en coréen** : `cast.ts` compare les consonnes du prénom (« 박민균 », « Park Minkyun »). Un soliste n'est accepté que confirmé ainsi.
- **Le wiki garde la priorité** : KOPIS ne corrige pas une date (il ignorait le troisième soir de NCT WISH), il ajoute seulement la page de billets. Le jour où le wiki annonce un concert de KOPIS, la ligne de KOPIS cède sa place.
- **Melon** : `ticket.melon.com` rend une page vide hors de Corée (HTTP 423). `tkglobal.melon.com` vend les mêmes concerts, sous le même numéro.
- **Concerts vendus en Corée et joués au Japon** : région vide, laissés de côté.
- **Mention obligatoire** en bas des pages de concerts, sous peine de couper la clé (`date-credit.tsx`).
- **Une clé refusée répond 200** avec `<errmsg>`. La clé est dans l'adresse : ne jamais écrire une adresse dans un journal.

### La billetterie : cherchée à la main (2027-01-01)

Aucun robot. `events.ticket_url` se remplit dans Admin → Contenu → « Concerts proches sans billets » (`setTicketUrl`), un lien par tournée et par pays. **Une date ajoutée à la main se cherche avec ses billets** ; le contrôle `concerts_without_tickets` signale celles du mois qui n'en ont pas.

Où chercher, du plus rentable au moins :

- **La page de l'organisateur**, qui donne toute une tournée d'un coup : `gaonproduction.com/tours`, `modone2025.com/tour`, `envolprod.com/en/<artiste>`, `jnbglobal.net`, `the-boxlive.com.au`, et la page Live Nation de l'artiste (`livenation.lat/en/<artiste>-tickets-adp…`).
- **Taïwan** : `tixcraft.com/activity`, Ticket Plus, KKTIX, `kham.com.tw`. La page `insidetaipei.com/whats-on/` donne le lien exact de chaque concert.
- **Hong Kong et Macao** : les salles (`asiaworld-expo.com`, `galaxymacau.com/ticketing/event-list/`, `studiocity-macau.com/en/events`).
- **Singapour, Malaisie, Thaïlande** : `ticketmaster.sg/activity`, `klconcert.com`, `thaiticketmajor.com/concert/`.
- **Japon** : le site japonais de l'artiste (`shinee.jp`, `nct-jp.net`, `smtown-official.jp`…). Il donne les préventes, puis toutes les billetteries, des mois avant Lawson.
- **Amérique, Europe** : la recherche de Ticketmaster ; `kpopconcertseurope.com/concerts`. AEG Presents et AXS pour le reste.

Ce qu'il faut savoir :

- **Ouvrir chaque page.** Tixcraft et Ticketmaster Singapour renvoient à l'accueil quand la vente n'est pas encore en ligne, et `tapyourtickets.com` donne des liens morts.
- **Pas encore en vente, c'est courant** : au 1er janvier 2027, la plupart des concerts d'avril à juin.
- **De faux sites de tournée existent** (`runitparis.com`, commande par WhatsApp). Seulement la salle, l'organisateur ou la billetterie.
- **Robots écartés** : le registre des spectacles de Taïwan ne connaît pas la K-pop ; Live Nation Asie a une liste lisible, mais ses conditions réservent les pages à un usage personnel ; les pages de Ticket Plus se construisent dans le navigateur.
- **Lawson Ticket ne répond pas à notre serveur** : 15 s puis 60 s d'attente, deux passages sur deux (2026-12-25 et 26), alors que son `robots.txt` permet `/search`. On n'insiste pas. Le robot, écrit le 25, est retiré.
- Beaucoup de tournées n'ont **jamais** de vente générale (ATEEZ : fan-club et WOWOW seulement).
- Les liens `l-tike.com/search/?lcd=84231` posés le 25 restent bons : un code par concert.
- **e+** (`eplus.jp`) : `robots.txt` interdit `/sf/search`. Un lien vers sa page d'artiste, lui, ne pose pas de problème.

### Sources examinées et écartées (2026-12-23)

- **dbkpop** : refuse les robots (HTTP 403 au premier passage réel). Retiré le jour même.
- **Images de Fandom** (`static.wikia.nocookie.net`) : 403 à notre robot, alors que l'API de texte répond. On respecte : cinq refus et `refreshMemberPhotos` s'arrête jusqu'au lendemain (`refused` dans `scrape_log`). Si Fandom rouvre, les photos reprennent seules.
- **Wikidata + Wikimedia Commons** (portraits, depuis le 2026-12-24) : gratuit, sans clé, robots bienvenus s'ils se présentent. Une requête SPARQL et deux appels Commons par jour. Le groupe se retrouve par son identifiant Spotify (`P1902`) ou YouTube (`P2397`) ; le membre par son nom, puis sa date de naissance. Pièges : un nom de famille seul (« Lee ») ne désigne personne ; les tailles d'image sont imposées (960 px) ; l'adresse est `query-next.wikidata.org`, l'ancienne ferme en juin 2027.
- **Images d'une vidéo YouTube** : `i.ytimg.com/vi/<id>/mq1.jpg` à `mq3.jpg` (petites) et `maxres1.jpg` à `maxres3.jpg` (1280×720) sont extraites de la vidéo. Une image absente répond 404 avec un carré gris de 120×90. Jamais choisies par un robot : deux sur trois montrent le groupe, un titre ou un décor.
- **MusicBrainz** : aucun concert ni sortie à venir exploitable.
- **Ticketmaster** : clé gratuite. Inutile pour les dates, que le wiki donne ; utile seulement pour un lien vers la billetterie, sans le Japon ni Taïwan ni Hong Kong.
- **Page concerts de kpopofficial** : environ 40 dates, déjà dans le wiki.

Deuxième tour le 2026-12-27 :

- **Précommandes d'Apple Music** : trois disques à venir pour nos 325 artistes, les trois déjà annoncés sur le site. Rien à gagner.
- **KOPIS** : branché le 2026-12-28, voir plus bas.
- **Songkick** : plus de nouvelles clés, et rien pour les projets personnels. **Bandsintown** : une clé par artiste, réservée à son équipe. **JamBase** : 1 000 demandes par mois, mais une carte bancaire et un tarif au-delà.
- **Photos de groupe de Wikimedia Commons** (`P18` sur Wikidata) : 127 des 196 artistes qui en cherchaient une, mais une sur trois date d'avant 2020, et certaines ne montrent qu'un membre. Les clips font mieux.
- **Wikipedia, « 2027 in South Korean music »** : la page n'existe pas encore ; le robot la demande déjà.
- **kpopping** : robots interdits. **kpopcomebacks**, **kpopcal** : concurrents directs, on ne les lit pas.

## 11. Debuts automatiques — kpop.fandom + gate de notabilité

### Architecture

Étage 3 du cron `scrape-comebacks` (zéro cron supplémentaire, Hobby-safe) — `src/lib/scrapers/debuts/` :

1. **Détection** : `Category:{YYYY}_debuts` sur kpop.fandom (MediaWiki `api.php`, aucun anti-bot sur l'API contrairement aux pages HTML — un 403 remonte en `blocked`, jamais silencieux). Diff contre `debut_candidates` (idempotence par `fandom_pageid`), ≤ 12 parses/run. Rollover : dès novembre, N+1 surveillé aussi.
2. **Parse infobox** : nom, date de debut (« August 5, 2026 » → ISO), label, membres (wikilinks `current`), handles SNS (`{{YouTube@|…}}`, `{{Instagram|…}}`), image (résolue via `imageinfo`, self-hostée bucket `group-photos`).
3. **Qui entre tout seul** (`debutGateDecision`, durci le 2026-12-25) : sa chaîne YouTube vérifiée `forHandle` compte 10 000 abonnés, ou 20 000 sans date de débuts. Rien d'autre : les fans Deezer sont ceux d'un nom, pas d'un artiste. Sinon → `pending`, revue `/admin`. Puis `refreshProminence` décide chaque jour s'il a sa place dans les listes générales.
4. **Création** : groupe + lineup (membres actifs) + **source `youtube_api` vérifiée** (channel_id posé → le cron scrape-youtube ingère les MVs tout seul dès le lendemain) + event `release` « {name} debut » (idempotent par (source_url fandom, group_id)). Pages pré-debut : badge « Pre-debut » + `noindex`.

### Premier drain (2026-07-13)

Catégorie 2026 = 133 pages. Résultat : **38 créés** (33 avec chaîne vérifiée ; AEN, ALPHA DRIVE ONE 754k subs, AND2BLE, NCT JNJM, VAYONN — qui était dans les unmatched music shows…), **94 pending**, 1 dismissed, 0 erreur. En régime établi : 0-2 nouvelles pages/jour.

### Pièges

- Les chemins HTML de fandom (`/wiki/...`, robots.txt) sont derrière un challenge Cloudflare — seul `api.php` passe. Si `blocked` apparaît dans scrape_log (`fandom_debuts`) depuis Vercel : re-router l'étage vers GitHub Actions (scheduler secondaire, pattern CRON_SECRET).
- La catégorie mélange groupes, membres et chansons → seules les pages avec infobox musicale sont retenues (le reste part en `dismissed / no-infobox`).

## 12. Images

Robot quotidien `refresh-images`.

1. **L'image d'un groupe** (`src/lib/images/group-image.ts`) : la vignette de son dernier clip où l'on voit au moins deux visages, parmi les cinq derniers ; sinon un visage ; sinon la dernière. Elle change donc toute seule à chaque sortie. Cloudinary compte les visages, sans clé ni module payant : une image d'un pixel de large par visage, plus un (`countFaces`). Il en voit parfois dans une peluche ou une statue : la vidéo rejoint `NOT_THEM`.
2. **Un soliste** porte son portrait. Sans clip ni portrait, l'avatar de la chaîne exclusive.
3. **Une image rangée dans `group-photos`** a été choisie dans l'administration, ou importée avec l'artiste : aucun robot n'y touche (`isFollowed`).
4. **Les bandeaux** : `channels.list part=brandingSettings` de la chaîne **exclusive** au groupe, jamais celle d'un label, avec `=w2560` au bout de l'adresse. Ordre d'affichage : `groupBannerSrc()`.
5. **Les portraits** : Fandom (`pageimages`), à tour de rôle, puis Wikimedia Commons. Le nom du fichier dit qui est dessus : « AM8IC_Chen » n'est pas le Chen d'EXO (`showsNamesake`).

Deezer et TheAudioDB sont écartés : recherche par nom, et visuels de 2018 à 2021.
