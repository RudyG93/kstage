# JOURNAL — journal de bord KStage

> **Une entrée par lot mergé sur `main`** (ou décision structurante), la plus récente en haut. L'état _courant_ du projet vit dans `PROJECT.md §9` ; ici c'est l'historique daté — le pourquoi, la vérification, les décisions. Règle d'entretien : `CLAUDE.md` § Journal de bord.
>
> Format : `## AAAA-MM-JJ — titre` puis **Branche/commit** · **Quoi** · **Pourquoi** · **Vérification** · **Décisions**.

## 2026-12-27 — Les disques oubliés

**Branche** : `fix/disques-oublies`.

**Pourquoi** : Rudy, sur aespa : « K-Pop Scream 1 et 2, et Better Things, ils sont sur Spotify mais il n'y a pas le lien ». Et rien sur tripleS. Premier passage du robot Spotify : 19 artistes, 484 pages, puis l'accès coupé pour 24 heures après 101 demandes.

| Erreur                                                                                          | Cause                                                                                                                                                        | Garde-fou                                                                                             |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| « Girls », mini-album d'aespa, absent. « GO LIVE » de Stray Kids et ONF, « NEW DNA » d'XG aussi | Apple ne vend « Girls » qu'en « Apple Music Edition », et toute édition était jetée sans vérifier que l'original existe. « GO LIVE » passait pour un concert | `originalOf` : une édition compte si l'original n'est dans aucune boutique. Vrais noms dans les tests |
| Des disques sur Spotify, sans lien chez nous                                                    | Rangés sous leur label (K-POP ScreaM), ou dans un disque plus long (Better Things)                                                                           | Recherche par leurs titres, avec pour preuve un titre chanté par l'artiste                            |
| « ENEMY » de TWICE ouvrait « superstars »                                                       | Faute de même titre, on prenait le seul disque du même jour                                                                                                  | Il faut que l'un traduise l'autre, ou le contienne                                                    |
| Accès Spotify coupé un jour, robot Images compris                                               | 250 demandes prévues, leur limite est vers 140 par jour                                                                                                      | 85 au plus. Un robot qui touche la limite fait patienter les autres (`spotifyPausedUntil`)            |

**Aussi** : le robot MusicBrainz passe huit fois par jour au lieu de deux, chaque artiste une fois par semaine au plus. Ce qu'il sait ne coûte pas de demande à Spotify. Au Japon on ouvre la page japonaise, ailleurs la mondiale.

**Essayé puis abandonné** : ajouter les duos. 433 lignes de plus, presque toutes des émissions et des séries chez les solistes.

**Vérification** : règles essayées sur les vrais noms de 323 artistes. 35 éditions gardées, relues une par une ; 0 doublon. Sur les 19 artistes lus : 505 disques sur 538 ont leur page Spotify, d'une source ou de l'autre.

## 2026-12-27 — La base ne se fige plus

**Branche** : `fix/gel-de-la-base`.

**Pourquoi** : un test de connexion a échoué, parce que Supabase a mis dix secondes à répondre. Dans ses journaux, quatre gels dans l'après-midi, presque tous quand Rudy ouvrait l'administration.

| Erreur                                                                             | Cause                                                                                                                                                                                           | Garde-fou                                                                                           |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| La base se fige quand on ouvre Admin → Robots                                      | Le contrôle « ce qu'un visiteur trouve » ouvrait vingt fiches d'un coup, à chaque affichage : 600 lectures en cinq secondes                                                                     | Deux par deux, et le rapport est gardé dix minutes. Un test compte les pages ouvertes en même temps |
| Une page renouvelle la session jusqu'à 89 fois, une heure après la dernière visite | `proxy.ts` (ex `middleware.ts`) était à la racine depuis mai ; avec un dossier `src/`, Next ne le lit que dans `src/`, sans prévenir. La session neuve n'était donc jamais rendue au navigateur | Contrat `proxy` : le fichier est à côté de `app`, et une session expirée se renouvelle une fois     |

**Vérification** : mesuré sur le site construit, session expirée. Page d'aespa : 89 renouvellements avant, 1 après. Accueil : 54, puis 1.

**Décision** : ce fichier ne tourne que pour un visiteur connecté. Les autres gardent leurs pages en cache.

## 2026-12-27 — Les pages Spotify, demandées à Spotify

**Branche** : `feat/pages-spotify`. Migration `0101_spotify_pages.sql` (appliquée).

**Pourquoi** : Rudy : « il n'y a pas l'album Lemonade Spotify […] RESCENE, il n'y a aucun lien ». Mesuré : 24 artistes lus sur 356, et chez eux 483 disques sur 642 avec leur page.

| Erreur                                               | Cause                                                                                                               | Garde-fou                                                                                |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Des pages manquantes chez des artistes déjà lus      | MusicBrainz ne les a pas : « LEMONADE » y est, sans adresse Spotify                                                 | On demande à Spotify. Contrôle « Disques sans page Spotify », avec le compte par artiste |
| 158 artistes sans lien Spotify du tout               | On attendait un lien venu d'ailleurs                                                                                | Recherche par un de leurs disques : même titre, même semaine, même nom                   |
| Décision « pas de clé Spotify », prise le matin même | J'avais lu les conditions d'accès sans regarder si le site en avait déjà un : le robot Images s'en sert chaque jour | Avant d'écarter une source, chercher dans `src/` et `.env.example`                       |

**Quoi** : robot « Pages Spotify », 1 fois par jour, 250 demandes au plus. Une nouveauté sans page passe devant, puis les artistes jamais lus, les plus suivis d'abord. L'ancien robot s'appelle maintenant « Fiches MusicBrainz ».

**Conditions de Spotify** : on ne garde que le numéro de la page, relu tous les trente jours. L'accès est réservé à un usage non commercial : à revoir si KStage devient payant.

**Vérification** : données en ligne relues après le passage du robot Apple Music : 322 artistes, 3 820 disques, 0 doublon, 0 date impossible. 39 pages Spotify ouvertes depuis le Japon : 38 s'écoutent.

## 2026-12-27 — Les discographies, contrôlées une par une

**Branche** : `fix/discographies-controlees`.

**Pourquoi** : Rudy : « même quand les choses fonctionnent bien […] tu n'as pas vérifié que c'était à 100 % OK ». Vrai. Cette fois, le code a tourné sur toutes les vraies données avant d'être livré.

| Erreur trouvée par le contrôle                                  | Cause                                                           | Garde-fou                                                                                                                    |
| --------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 136 artistes sur 356 sans page Apple Music (KATSEYE, DAY6, RM…) | Personne ne la cherchait : on attendait un lien venu d'ailleurs | Le robot cherche par le nom, et exige un disque sorti le même jour qu'un clip connu. Contrôle « Artistes sans aucun disque » |
| 5 pages d'un autre : A.C.E, TIMT, Puzzle, Jimin, GIRLSET        | Un lien trouvé par le seul nom                                  | Une page faite surtout de disques d'avant les débuts est refusée et signalée                                                 |
| Un disque sur deux lignes (« Dingga » et « 딩가딩가 »)          | Apple le vend sous deux noms, ou le ressort                     | `merge.ts` les réunit. Contrôle « Disques affichés deux fois »                                                               |
| « XOXO (Repackage) » aurait ouvert « XOXO » sur Spotify         | MusicBrainz range la réédition avec l'original                  | Spotify confirme le titre de chaque page. Contrôle quotidien sur 25 artistes                                                 |
| Titres bavards, versions « JP ver. », « (Voice Memo) »          | Règles essayées sur moins de titres                             | Vrais titres dans les tests                                                                                                  |
| VERIVERY : débuts le 1er septembre 2019                         | Jour et mois inversés (9 janvier)                               | Corrigé en base. Les autres dates vérifiées de la même façon : aucune autre                                                  |

**Règle** : `CLAUDE.md` § « Avant de dire que c'est fini ».

**Vérification** : 325 artistes lus dans quatre boutiques, 3 830 disques. 0 doublon, 0 homonyme. 3 artistes ont une page mais pas encore de disque (PINKVERSE, New-L, et Lee Know, dont l'EP sort le 19 janvier). Les 120 pages Spotify connues s'ouvrent. 109 liens d'artiste écrits en base.

**Pas couvert** : 31 artistes restent sans page (une vingtaine de tentatives par jour). AVION, ANGEL NOISE et Kubin : Apple mêle leurs disques à ceux d'un homonyme.

## 2026-12-27 — Des liens qui mènent au disque

**Branche** : `fix/liens-des-disques`. Migrations `0099_apple_albums.sql` et `0100_apple_albums_indonesia.sql` (appliquées).

**Pourquoi** : Rudy, sur la page d'EXO : des liens Apple Music vers une page morte ou l'accueil de l'artiste, des liens Spotify qui ne mènent pas au disque, des disques sans lecture, et rien sur la plupart des groupes.

| Erreur                                                       | Cause                                                                                                                                                           | Garde-fou                                                                               |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Liens Apple Music morts                                      | Un disque n'a pas le même numéro partout. MusicBrainz en donne un, d'une boutique au hasard, et on jetait le pays : 22 numéros sur 82 n'existaient pas au Japon | `lib/discs/stores.ts` décide seul de la boutique, pour toutes les pages. Tests par pays |
| Le même défaut sur Comebacks, en Corée et en Asie du Sud-Est | On ne connaissait que « Japon » et « le reste » : 72 disques sur 198 morts en Corée, 31 en Indonésie                                                            | Contrat `useful-links` : chaque pays, le numéro qui y existe                            |
| Le bouton Spotify ouvrait une recherche                      | Ajouté le matin même pour les disques sans page connue                                                                                                          | Un logo mène au disque, ou n'est pas là. Test sur les liens affichés                    |
| Pas de lecture sur certains disques                          | Le lecteur demandait la page Spotify                                                                                                                            | Sans elle, le lecteur d'Apple Music. Testé à l'écran                                    |
| OBSESSION, LOTTO, Overdose absents chez EXO                  | MusicBrainz est incomplet                                                                                                                                       | La liste vient d'Apple Music, qui les a tous                                            |

**Quoi** : table `apple_albums`, robot « Discographies » (Apple Music, 1 fois par jour, tous les artistes en un passage). L'ancien robot devient « Pages Spotify ». Il retrouve aussi la page Apple Music des artistes qui n'en avaient pas, par un disque déjà reconnu : 56, dont ALPHA DRIVE ONE.

**Vérification** : le code essayé sur les vraies réponses d'Apple, quatre boutiques. EXO : 30 disques, tous présents au Japon. ALPHA DRIVE ONE : 5. IU : 40. Les numéros américains existent tous en France, en Espagne et au Brésil.

**Décision** : sur Comebacks, le bouton Spotify garde la recherche quand la page n'est pas connue. Les disques y sont trop récents pour MusicBrainz.

## 2026-12-27 — Les discographies, au premier passage

**Branche** : `fix/discographies-plus-vite`. Migration `0098_discs_without_link.sql` (appliquée).

**Pourquoi** : Rudy a lancé le robot : 8 artistes lus en 4 minutes. À ce rythme, trois semaines pour tous.

| Erreur                                         | Cause                                                                                                                                | Garde-fou                                                                                    |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Robot trop lent                                | MusicBrainz refuse une demande sur trois aux heures chargées et dit de revenir 1 seconde plus tard ; le robot attendait jusqu'à 17 s | Test : au plus 1,5 s après un refus, jamais plus d'une demande par seconde                   |
| Trois demandes par artiste au lieu d'une       | L'artiste cherché un par un, et sa fiche relue pour des liens qu'il avait déjà                                                       | Cinquante artistes par demande. Un test compte les demandes                                  |
| « NEVER SAY NEVER » absent chez ZEROBASEONE    | Un disque sans adresse d'écoute était écarté                                                                                         | Un album daté est listé quand même, avec une recherche Spotify. Vraies fiches dans les tests |
| (évitée) Un disque annoncé affiché comme sorti | Rien ne regardait la date                                                                                                            | Testé la veille et le jour                                                                   |

**Aussi** : les artistes les plus suivis passent d'abord, puis les plus connus.

**Vérification** : sauvegarde contrôlée table par table, aucune ligne ne manque (2,5 Mo). Lecteur Spotify essayé en ligne sur la page d'EXO, à la largeur d'un téléphone.

## 2026-12-27 — Les disques de chaque artiste, à écouter sur place

**Branche** : `feat/sorties`. Migration `0097_discs.sql` (appliquée).

**Pourquoi** : Rudy : « si on s'intéresse à un groupe et qu'on atterrit sur sa page, ça pourrait être sympa d'avoir un accès direct aux releases ».

**Quoi** :

- Section **Discographie** sur les pages de groupe et de soliste : les cinq derniers disques, puis tous. Au clic, le lecteur de Spotify s'ouvre sur place, avec la pochette et les morceaux. Boutons Spotify et Apple Music vers le disque lui-même.
- **Comebacks** : le bouton Spotify ouvre le disque quand on le connaît, au lieu de lancer une recherche.
- Robot « Discographies », deux fois par jour : MusicBrainz, une base libre. Une partie des artistes à chaque passage, ceux qui attendent depuis le plus longtemps d'abord. Il complète aussi les liens (Spotify, réseaux) des artistes qui n'en avaient pas.
- Sept langues, page de confidentialité à jour (YouTube et Spotify ne sont contactés que si on ouvre leur lecteur).

**Décisions** :

- Pas de clé Spotify : elle demande un compte Premium, et son quota est court. Leur lecteur intégré n'en a pas besoin.
- Un artiste se retrouve par son lien Spotify. À défaut, par son nom **et** un disque sorti dans les mêmes jours qu'un de nos clips : essayé sur UNIS, BESTie et KickFlip, qui ont tous des homonymes.
- Remix, lives et bandes originales n'y sont pas. Un single du même nom que l'album non plus.
- MusicBrainz invente parfois une date (« MY WORLD » au 1er janvier) : on prend celle de l'édition en ligne, et on n'affiche que l'année.

**Garde-fous** : une panne chez eux n'efface rien ; aucun lecteur ne se charge avant un clic ; un lien choisi à la main n'est jamais remplacé.

## 2026-12-27 — Quatre langues de plus

**Branche** : `feat/quatre-langues`. Migration `0096_four_locales.sql` (appliquée).

**Pourquoi** : Rudy : « si ça touche la K-pop, ce serait dommage de ne pas mettre du coréen ». L'espagnol, le portugais du Brésil et l'indonésien suivent les pays qui écoutent le plus de K-pop.

**Quoi** : coréen, espagnol, portugais du Brésil et indonésien : 690 textes chacun, dates, pays, pluriels, notifications, agenda, pages légales. La langue du navigateur est choisie toute seule. Chacun ne télécharge que la sienne.

- Au Brésil, un concert est un « show » : les émissions y sont des « programas ».
- En indonésien, on compte « H-3 » et « Hari H ».
- Le coréen passe à la ligne entre deux mots, jamais au milieu.
- Le chinois attend : la Chine peut bloquer les adresses `.vercel.app`.

| Erreur                                            | Cause                                                                     | Garde-fou                                                                               |
| ------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| En japonais, un clip de 3 ans s'affichait « 3歳 » | « {n} ans » servait à la fois à l'âge d'une personne et à celui d'un clip | Le clip dit « il y a 3 ans ». Il ne reste qu'un texte pour l'âge, réservé aux personnes |

**Garde-fous** : oublier une langue empêche le site de compiler ; le test des polices couvre aussi le coréen ; aucune phrase coréenne ou japonaise ne peut rester en alphabet latin.

**Vérification** : douze pages, quatre largeurs d'écran, quatre langues : aucun débordement, aucun bouton coupé.

**Reste** : aucune de ces traductions n'a été relue par quelqu'un dont c'est la langue.

## 2026-12-27 — La base est sauvegardée chaque jour

**Branche** : `feat/sauvegarde`. Migration `0095_backups_bucket.sql` (appliquée).

**Pourquoi** : l'offre gratuite de Supabase ne sauvegarde rien. Le travail fait à la main (billets, concerts, portraits, lignes masquées) n'existait qu'à un endroit.

**Quoi** :

- Robot « Sauvegarde », chaque jour à 14 h au Japon : neuf tables du catalogue dans un fichier compressé, rangé dans un espace privé, relu octet par octet. Quatorze jours gardés.
- **Jamais les comptes** : ni profils, ni suivis, ni avis, ni commentaires. Les photos n'y sont pas non plus, seulement leurs adresses.
- **Admin → Robots → Sauvegarde** : lancer, télécharger la dernière.
- Remettre en place : `npx tsx scripts/restore-catalogue.ts <fichier>` compte les écarts, `--write` écrit. Rien n'est supprimé.
- Deuxième copie sur Cloudinary, dès que `CLOUDINARY_API_KEY` et `CLOUDINARY_API_SECRET` sont dans Vercel. Sans elles, une base perdue emporte ses sauvegardes : télécharger le fichier de temps en temps.

**Garde-fous** : un test vide une base et la restaure à l'identique ; chaque nouvelle table doit être sauvegardée ou écartée exprès, sinon les tests échouent ; aucune colonne de personne ne peut entrer dans le fichier ; un jour sans sauvegarde réussie déclenche l'alerte des robots.

## 2026-12-27 — Le japonais n'est plus écrasé

**Branche** : `fix/japonais-ecrase`.

**Pourquoi** : Rudy voyait les caractères du menu « comme écrasés horizontalement », et des textes qui reviennent à la ligne sur l'accueil.

**Vérification** : largeur des caractères mesurée sur son PC, police par police, puis dix pages relues en japonais à quatre largeurs d'écran.

| Erreur                                                     | Cause                                                                                                                    | Garde-fou                                                                           |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| Kana écrasés dans le menu et les textes                    | « Yu Gothic UI », choisie pour Windows, dessine les kana à 76 % de leur largeur. Invisible depuis Linux, où je vérifiais | Test navigateur « En japonais » : il lit la police que la page applique vraiment    |
| Titres japonais collés                                     | La règle qui annulait le resserrement perdait contre les classes `tracking-*`, d'une couche plus forte                   | Le même test refuse tout espacement négatif sur un texte japonais                   |
| « 28日 » coupé en deux lignes sur l'accueil                | En japonais, `Intl` ajoute 日 au numéro du jour, trop large pour la colonne                                              | `your-week.test.tsx` : le grand chiffre n'est qu'un nombre, dans toutes les langues |
| L'accueil débordait de 9 px sur les tout petits téléphones | Une grille sans colonne de départ prend la largeur de son plus long titre. Trois autres grilles avaient le même défaut   | Contrat `narrow-screens`                                                            |

**Décisions** : étude des langues et des sorties sur les pages de groupe faite le même jour, voir le BACKLOG.

## 2026-12-26 — Les concerts que le wiki ne connaît pas

**Branche** : `fix/concerts-a-la-main`.

**Pourquoi** : Rudy s'étonnait du peu de concerts en Corée. Comparé à la liste des tournées 2027 de Soompi, Kpop Wiki ignore les concerts de 18 artistes suivis (Taeyeon, Taemin, AKMU, EVNNE, XLOV…), et BTS et aespa au Japon.

**Quoi** : ces concerts sont ajoutés à la main, en base, sans `source_id`. Dates de BTS et d'aespa vérifiées sur les annonces officielles, les autres viennent de Soompi (mise à jour du 22 décembre). Le bas des pages de concerts crédite maintenant les deux.

| Erreur                                                               | Cause                                                                     | Garde-fou                                                                                                       |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Des tournées entières absentes sans que rien ne le dise              | Une seule source de concerts, et aucun contrôle ne la compare à une autre | Pas encore : une deuxième source, essayée d'abord depuis Vercel (BACKLOG)                                       |
| (évitée) Un concert ajouté à la main serait apparu deux fois ensuite | Le robot ne regardait que ses propres lignes                              | Le jour où le wiki le connaît, la ligne à la main est masquée et son lien de billets passe à la nouvelle. Testé |

## 2026-12-26 — Les billets hors du Japon

**Branche** : `fix/billets-qui-suivent`.

**Pourquoi** : « je vois les 5 concerts prévus en France, et à part le lien K-pop fandom, il n'y a rien d'autre ».

**Quoi** :

- **100 pages de billets posées** hors du Japon, cherchées à la main : 63 dates sur 84 en Occident, 81 sur 114 en Asie, Japon compris. En France, quatre sur cinq. Le reste n'est pas en vente, ou pas annoncé (TXT, ZEROBASEONE aux États-Unis).
- **Admin → Contenu** : la liste des concerts sans billets couvre tous les pays, sur les trois prochains mois.
- Pages officielles seulement : salle, organisateur ou billetterie. De faux sites de tournée circulent (`runitparis.com`, `enhypenbloodsaga.com`) : ne jamais les lier.

| Erreur                                                                  | Cause                                                                                                     | Garde-fou                                                                              |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| (évitée) Un concert dont la date bouge aurait perdu son lien de billets | L'adresse d'une étape contient son premier jour : un soir ajouté avant les autres fait une nouvelle ligne | Le lien suit l'étape. Testé avec BTS à Melbourne, où un soir vient d'être ajouté avant |

**Reste** : le wiki ne connaît pas tous les concerts. Il manque au moins BTS au Japon, aespa au Japon, Taeyeon, XLOV, NouerA et Minho.

## 2026-12-26 — La billetterie du Japon, sans robot

**Branche** : `feat/billets-a-la-main`.

**Pourquoi** : deuxième passage du robot Billetterie, deuxième silence de Lawson Ticket, même avec 60 secondes. Rudy : « si c'est juste une recherche à faire sur internet, pourquoi ne peux-tu pas la faire toi-même ? »

**Quoi** :

- **Le robot est retiré** (route, code, tests, lignes de l'administration).
- **Les liens se cherchent à la main** : quinze des seize dates manquantes ont une page officielle avec leurs billets. Reste IU (Tokyo Dome, avril), dont la vente n'est pas annoncée.
- **Admin → Contenu** liste les tournées au Japon sans billets. Un lien collé vaut pour toutes leurs dates.

| Erreur                                      | Cause                                                                                    | Garde-fou                                                                                                     |
| ------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Un robot livré le 25 qui n'a jamais rien lu | Le site avait été essayé depuis un navigateur au Japon, pas depuis notre serveur à Paris | Une nouvelle source s'essaie d'abord depuis Vercel (`SCRAPING.md`). La liste des manquants se voit sans robot |

**Vérification** : liste essayée sur mobile contre la fausse base (sept lignes, un lien collé, six restent, rien ne déborde).

## 2026-12-26 — Premier passage planifié des robots

**Branche** : `fix/controles-du-26-decembre`.

**Quoi** : relecture du passage de midi. 282 groupes trouvés sur 282, aucune arrivée ni séparation à tort, 44 artistes discrets, IRION toujours à part, aucun événement attribué à tort aux sous-unités de tripleS. Le robot des sorties tient en 20 secondes sur 300. Quatre choses n'allaient pas.

| Erreur                                                                 | Cause                                                                                                   | Garde-fou                                                                                           |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Le robot Billetterie s'est arrêté sans rien lire (01 h 15)             | Lawson Ticket n'a pas répondu en 15 secondes à notre serveur de Paris                                   | 60 secondes par recherche, et un arrêt propre avant la coupure des 300, testé                       |
| « ∞! » introuvable dans la recherche                                   | La recherche ne garde que les lettres et les chiffres : il n'en a pas                                   | Il se cherche tel quel. Ajouté à la liste des noms testés                                           |
| Le contrôle « Artistes qu'un visiteur trouve mal » est passé de 6 à 14 | Il réclamait un clip aux sous-unités, dont les clips sont rangés chez tripleS                           | Il les ignore, testé avec Moon et Cluez                                                             |
| Trois membres de StelLive « nées » en juin 2023                        | Pour un artiste virtuel, MusicBrainz donne le jour de ses débuts là où il donne la naissance des autres | Une naissance de moins de dix ans est refusée, testé avec Akane Lize. Les trois dates sont retirées |

**Reste** : Arahashi Tabi a deux fiches chez StelLive depuis le 16 août (`stellive-tabi-arahashi` est la vide). La suppression attend l'accord de Rudy.

## 2026-12-25 — Les sous-unités de tripleS

**Branche** : `feat/sous-unites-triples`. Migration `0094_part_of.sql` (appliquée).

**Pourquoi** : « j'ai l'impression qu'il y avait d'autres sous-unités rattachées à tripleS ». Il y en a seize ; deux avaient une page.

**Quoi** : dix pages de plus, celles qui ont un clip (Acid Angel from Asia, +(KR)ystal Eyes, LOVElution, EVOLution, Visionary Vision, ∞!, Moon, Sun, Neptune, Zenith). On y arrive par tripleS ou par la recherche ; l'annuaire ne les liste pas. Le bouton y dit « Suivre tripleS » : tout sort sous ce nom.

| Erreur                                                      | Cause                                                                                       | Garde-fou                                                                                        |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| (évitée) « Moon » allait recevoir les sorties de Moon Byul  | Les robots cherchent chaque artiste par son nom, et ceux-là sont des mots de tous les jours | `groups.part_of` : les robots les ignorent. Le contrat `sub-units` relit chaque liste d'artistes |
| Huit membres de tripleS, Heekie et Juhwan sans anniversaire | Le robot ajoutait les arrivées sans lire leur page                                          | Leur date de naissance est lue dans le même passage, testé avec ShiOn                            |
| L'anniversaire de Kaede pouvait s'afficher au nom d'Aria    | Entre deux fiches d'une même personne, la première venue gagnait                            | Son groupe d'origine d'abord, testé avec trois groupes                                           |

**Décision** : ACID EYES, NXT, Glow et Alphie n'ont pas de clip chez nous, donc pas de page.

## 2026-12-25 — La billetterie du Japon, et ce qui manquait aux sorties

**Branche** : `feat/billets-et-sous-unites`. Migration `0093_tickets_and_world_store.sql` (appliquée).

**Pourquoi** : « surtout le Japon, là où il y a le plus de concerts » ; « 225 disques sur 256, ça fait un trou, tu me dis pas pourquoi ».

**Quoi** :

- **Billets** : un bouton sur les concerts au Japon en vente chez Lawson Ticket, 29 dates sur 44 le premier jour. Les 15 autres ne sont pas encore en vente au public. Nouveau robot « Billetterie », chaque jour à 14 h au Japon.
- **Sous-unités** : la page d'Aria ou d'Aura montre leurs clips, sortis sous le nom de tripleS. Elle était vide.
- **Sorties** : six lignes masquées, qui n'étaient pas des sorties (reports, annonces sans titre, doublons).

| Erreur                                                             | Cause                                                                                              | Garde-fou                                                                                                     |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 94 liens Apple Music sur 223 vides hors du Japon                   | Un disque a souvent un numéro par boutique ; seule la japonaise avait été essayée, depuis le Japon | Deux numéros par disque, le lien suit le pays du visiteur. Le contrat `useful-links` lit les deux cas         |
| « 雪の星 », « Go Ahead », « 24/11 » introuvables                   | Apple traduit certains titres, et sa recherche ne rend rien devant un « / », un « & » ou un « x »  | Deuxième recherche dans la discographie : le seul disque de la semaine, sorti ce jour-là. Testé avec ces noms |
| UNCHILD affiché trois fois : 2 septembre, 24 septembre, 5 novembre | Une sortie reportée garde ses anciennes annonces quand elles viennent d'une autre page             | Contrôle quotidien `unfound_releases` : ni disque ni clip une semaine après                                   |
| ShiOn, JooBin et SeoAh en double entre tripleS et Aura             | Le robot ajoutait les arrivées après avoir lu les fiches à relier : il fallait un second passage   | Reliées dans le même passage, testé avec Aura                                                                 |

**Décisions** : e+ interdit sa recherche aux robots, Lawson Ticket la permet : c'est lui qu'on lit. Ticket Pia fait doublon. Bandsintown couvre l'Asie, mais réserve son API aux artistes. Ticketmaster (Amériques, Europe, Océanie) : Rudy créera la clé plus tard.

## 2026-12-25 — Minnie et Aura enfin visibles

**Branche** : `fix/premiere-image`.

**Pourquoi** : Rudy vient d'ajouter Minnie depuis l'administration, elle n'apparaît pas. Aura non plus, alors que sa fiche Kpop Wiki a une photo.

**Quoi** : Minnie reprend la fiche d'i-dle (photo, date de naissance, son EP) ; Aura prend la vignette de son clip « Dream Drip ». Corrigé en base tout de suite, et dans le code pour les prochains.

| Erreur                                                    | Cause                                                                                                                                                                             | Garde-fou                                                                                                          |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Minnie ajoutée en inconnue, sans photo, donc invisible    | On ne reliait deux fiches qu'à la date de naissance, et une nouvelle fiche n'en a pas                                                                                             | Le wiki nomme sa page « Minnie (i-dle) » : `memberBehind` retrouve le membre. Testé avec l'homonyme de PTMRS       |
| L'image de la fiche d'Aura annoncée ce midi, jamais venue | Fandom refuse ses images aux robots (5 refus sur 5 encore ce 25 décembre). Le code ajouté plus tôt aujourd'hui aurait échoué chaque jour : il n'avait été essayé que sur le texte | Dernier recours remplacé : la vignette du dernier clip officiel, même sorti sur la page du groupe. Testé avec Aura |

## 2026-12-25 — Des liens qui mènent quelque part

**Branche** : `feat/petites-retouches`. Migration `0092_apple_music.sql` (appliquée).

**Pourquoi** : dix retours de Rudy en naviguant. Le fil commun : on clique, et rien, ou pas ce qu'on attendait.

**Quoi** :

- **Comebacks** : un disque sorti mène à lui-même, sur Apple Music et Spotify. Nouveau robot « Liens d'écoute », chaque soir à 21 h au Japon : il reconnaît l'album par son nom **et** sa date. Les sources des dates sont créditées une fois, en bas de page.
- **Sous-unités** : tripleS montre Aria, TWICE montre MISAMO, et chacune renvoie à son groupe. Rien à saisir : une sous-unité est un groupe dont tous les membres font partie d'un plus grand (`src/lib/groups/sub-units.ts`). Sept liens au 25 décembre, tous justes.
- **Concerts** : chaque salle ouvre Google Maps. Les miniatures mènent au groupe, ici et sur les comebacks.

| Erreur                                                                 | Cause                                                                                                                                        | Garde-fou                                                                                                      |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| « Afficher 20 de plus », puis plus moyen de réduire                    | Un `<details>` dont le bouton disparaissait à l'ouverture ; même chose sur les épisodes et les clips                                         | `Expandable`, partout. Le contrat `useful-links` déplie, replie, et refuse l'ancien motif                      |
| Les trois colonnes défilaient l'une après l'autre                      | Colonnes de côté fixées par le haut : plus hautes que l'écran, leur fin n'apparaissait qu'au bout de la page                                 | `Rail` les fixe par le bas. Contrat : pas d'autre `<aside>` dans le site                                       |
| Certaines salles liées à un plan, sur téléphone seulement              | L'iPhone fabrique ses liens pour les adresses qu'il reconnaît ; le site n'en avait aucun                                                     | Un lien pour chaque salle, détection de l'iPhone coupée. Contrat : chaque salle a son plan                     |
| « Kpop Official » écrit sans lien, SKZ-REPLAY lié à la page de l'année | La source servait à la fois de crédit et de lien : on affichait un concurrent qu'on ne voulait pas lier, et une page qui n'est pas la sienne | `eventSource` ne rend que des pages utiles, le crédit est à part. Le contrat lit la page avec ces deux sorties |

**Vérification** : le module essayé sur les vraies réponses d'Apple pour toutes les sorties de l'année avant d'écrire quoi que ce soit.

**Décisions** : album.link essayé puis écarté : ni Spotify ni YouTube Music sur les sorties coréennes. L'API Spotify aussi : quota trop court ; son lien lance la recherche, qui donne l'album en premier.

## 2026-12-25 — Le robot des séparations essayé sur les vraies pages, et des caches neufs

**Branche** : `fix/caches-a-jour`.

**Quoi** : le code en ligne a lu les 268 groupes sur Kpop Wiki sans rien écrire. 266 reconnus, aucune séparation ni aucun départ à refaire : le premier passage était juste. Il ajoutera 14 membres (dont huit de tripleS) et rattachera une vingtaine de fiches en double (Zhang Hao, Mashiro, Rosé…).

| Erreur                                                              | Cause                                                                                                        | Garde-fou                                                                                    |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Karin (IRION) allait devenir Kaede (tripleS)                        | Une fiction donne des personnages : le lien mène à l'actrice                                                 | Une page « fictional » ne relie personne. Testé avec la fiche d'IRION                        |
| « Ahn Yujin » et « Gahyeon » introuvables                           | Le wiki écrit An Yujin et Gahyun                                                                             | `bySound`, testé avec ces deux noms                                                          |
| Les artistes discrets encore dans l'annuaire après la mise en ligne | Vercel garde les caches d'un déploiement à l'autre : la nouvelle colonne manquait dans les anciens résultats | `sharedCache` change de clé à chaque mise en ligne ; ESLint refuse `unstable_cache` ailleurs |

## 2026-12-25 — Une sortie est un jour, pas une heure manquante

**Branche** : `feat/sorties-du-jour`.

**Pourquoi** : « hier White Lullaby à midi, aujourd'hui tripleS, USPEER, Hi-Fi Un!corn \"heure à venir\", c'est pas cohérent ». Mesuré : 128 sorties sur 318 n'ont pas d'heure connue, et 83 % des heures connues sont 18:00 KST. L'heure n'est donc qu'un bonus.

**Quoi** : une sortie s'affiche à son jour. Son heure n'apparaît que si l'agence l'a donnée, et tant qu'elle est à venir ; ensuite, « Sorti ». L'album et son clip du même jour ne font plus qu'une ligne : le clip, à son heure exacte, qui nomme l'album. La page des comebacks précise que la date est celle de la sortie en ligne : sur 600 fiches 2026, les 17 qui donnent plusieurs dates mettent toujours celle-ci en premier.

| Erreur                                                                 | Cause                                                                                                   | Garde-fou                                                                               |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| « Heure à venir » le jour même de la sortie                            | Une heure inconnue était traitée comme une annonce incomplète                                           | Contrat `tests/contracts/release-days` : part des données du 25 décembre et lit l'écran |
| La sortie du jour quittait l'accueil à 00:01                           | Sans heure, elle est rangée à minuit à Séoul, et l'accueil ne gardait que ce qui vient après maintenant | `isAhead`, testé à Tokyo et à Los Angeles                                               |
| Dans l'agenda du téléphone, la sortie tombait la veille à 16 h à Paris | Même cause : minuit à Séoul pris pour une heure                                                         | Journée entière dans le flux iCal, dans le même contrat                                 |
| Une sortie annoncée le jour même n'entrait pas                         | Le robot passe à midi et comparait à l'heure qu'il est                                                  | Comparaison au début du jour, à Séoul                                                   |
| Une première YouTube programmée apparaissait dans « Vient de sortir »  | Les listes de clips triaient par date sans exclure le futur                                             | Trois requêtes bornées à maintenant                                                     |

## 2026-12-25 — Les artistes confidentiels passent au second plan

**Branche** : `feat/discrets`. Migration `0091_discreet_artists.sql` (appliquée).

**Pourquoi** : « il y a peut-être trop de groupes […] trop éloignés de la K-pop un peu traditionnelle ». Mesuré : 357 artistes, dont 106 jamais vus dans une émission et sous 100 000 abonnés.

**Quoi** : 47 artistes sont « discrets ». Ils gardent leur page, la recherche et ceux qui les suivent, et quittent les listes générales (accueil, calendrier, comebacks, concerts, clips, nouveautés). L'annuaire les propose en bas de page. Un artiste est au premier plan s'il vient de la liste d'origine, est passé dans une émission, a 50 000 abonnés (100 000 sans sortie depuis un an), ou partage un membre avec un artiste connu. Recompté chaque jour (`src/lib/groups/prominence.ts`).

**Décisions** : rien n'est supprimé. Pas de critère « virtuel » : PLAVE remplit des salles, son public décide. Admin → Contenu permet d'imposer « Premier plan » ou « Discret ».

| Erreur                                                                | Cause                                                                                                                          | Garde-fou                                                                                                                     |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Bliss, Aura, Nebula entrés tout seuls sans que personne ne les écoute | Deezer ne connaît que des noms : la porte a compté les 100 314 fans d'un autre Aura                                            | `debutGateDecision` n'écoute plus que la chaîne YouTube vérifiée. Testé sans chaîne                                           |
| Photos d'autres groupes sur Aura (tripleS) et Bliss (un duo)          | L'administration ne montrait qu'un nom, et ces noms sont partagés                                                              | « Ajoutés, mais invisibles » dit l'agence, les membres et mène à la bonne fiche (`groups.wiki_page`).                         |
| MISAMO, V8, Aura sans lien avec TWICE, Seventeen, tripleS             | Une personne n'était reliée d'un groupe à l'autre que le jour de l'ajout, et par sa date de naissance, souvent encore inconnue | `samePeople` relie par la page wiki de la personne, chaque jour. Testé sur un passage complet, deux fois de suite             |
| Les clips « sortis au même moment » montraient encore tout le monde   | Une dixième liste, oubliée                                                                                                     | Contrat `tests/contracts/discreet` : une requête d'événements dit de qui elle parle, ou `discreet`. C'est lui qui l'a trouvée |

## 2026-12-25 — Un robot pour les séparations et les pauses

**Branche** : `feat/separations`. Migration `0090_group_status.sql` (appliquée).

**Quoi** : chaque jour, la fiche Kpop Wiki de chaque groupe dit s'il est séparé, en pause, reformé, renommé, et qui en est parti ou arrivé. Premier passage fait à la main avec le même code : 20 séparations, 4 pauses, 26 départs, 46 membres en pause, 65 membres qui manquaient. ARrC et UNIS vérifiés dans la presse : même jour.

| Erreur                                                            | Cause                                                                                                       | Garde-fou                                                                                                        |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| UNIS, TRI.BE, BADVILLAIN affichés en activité                     | Aucun robot ne lisait les séparations : quatre dates, posées à la main                                      | `group_status`, chaque jour. Moins de la moitié des groupes reconnus = robot signalé en panne                    |
| « En pause » sur tout groupe sans sortie depuis un an             | L'étiquette était déduite du silence                                                                        | « En pause » n'est affiché que s'il est lu ; sinon « Rien depuis 2025 ». Testé sur le texte français de la tuile |
| Sung Han Bin, MOONBONA, Moong Myang, Hebi rangés dans les groupes | La fiche s'appelle tantôt `Infobox person`, tantôt `Infobox_person` : le tiret bas rendait la page inconnue | `detectInfoboxKind` testé avec les deux écritures                                                                |
| MONSTA X débuté en 2014, QWER en 2024                             | Dates saisies à la main au départ, un an à côté                                                             | Le robot reconnaît un groupe à sa date : une date fausse le laisse « non trouvé »                                |

## 2026-12-25 — Premier passage des nouveaux robots

**Branche** : `fix/deja-la`.

**Relevé** : images 5 reprises sur 5, 0 échec, toutes créditées. Clips : 11 vidéos supprimées de YouTube, masquées. A2O LITE a ses clips. Audience : 48 candidats et 39 noms relus, « 베이비돈크라이 » reconnu comme Baby DONT Cry, MY:RAKL entré seul en passant 10 000 abonnés.

| Erreur                                                     | Cause                                                                                 | Garde-fou                                                                                                          |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| « Mark Lee » à trier, alors que Mark (NCT) est sur le site | Un soliste n'était comparé que par son nom, trop sujet aux homonymes                  | Sa chaîne YouTube le désigne, si elle n'appartient qu'à un artiste de même nature (un membre n'est pas son groupe) |
| ADAP à trier deux fois                                     | Les deux files ne se connaissaient pas                                                | `withoutTwins`, testé                                                                                              |
| VVS affiché en activité, séparé depuis le 10 octobre       | Aucun robot ne lit les séparations ; la chaîne supprimée ne laissait qu'une page vide | Contrôle quotidien `vanished_groups` : tous les clips perdus d'un coup                                             |

**Reste** : seuls quatre groupes portent une date de séparation, et une cinquantaine n'ont rien sorti depuis un an. À vérifier un par un, ou par un robot.

## 2026-12-24 — Le tri de l'admin : ceux qui comptent, et les autres à part

**Branche** : `feat/tri-allege`. Migration `0089_lineup_audience.sql` (appliquée).

**Pourquoi** : 209 artistes repérés sur Fandom et 44 vus à la télé attendaient une décision, tous sur le même plan. Pour environ 240 d'entre eux, la seule bonne réponse est « pas encore ».

**Quoi** : À faire ne montre que ceux qui passent la barre d'audience, montent vite (+50 % et 1 000 abonnés), ou débutent à moins de 30 jours. Mesuré : une quinzaine sur 209. Les autres sont sous « Encore peu suivis ». Personne n'est écarté : dès que l'audience monte, la ligne remonte.

| Erreur                                                                                    | Cause                                                                                   | Garde-fou                                                                                                                                 |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Rien ne distinguait TEEN TOP d'un inconnu                                                 | L'audience lue chaque jour servait à ajouter d'office, sans jamais être enregistrée     | `payload.audience` et `lineup_unmatched.audience`, relus par le robot Sorties                                                             |
| 122 candidats sans chaîne YouTube n'étaient jamais relus                                  | La chaîne n'était cherchée que le jour où Fandom listait l'artiste                      | `findLateChannels` : dix par jour, les plus anciens d'abord                                                                               |
| « 베이비돈크라이 » à trier, alors que Baby DONT Cry est sur le site ; ses passages perdus | Son nom coréen manquait à ses alias                                                     | `rateLineupArtists` lit la fiche Fandom dans toutes ses écritures, ajoute l'alias et ferme la ligne. « Ajouter » comprend aussi le coréen |
| Un artiste nommé « HEART OF WOMAN _\* 출연자는 사정상… »                                  | SBS écrit sa mention légale en italique depuis novembre ; la règle attendait une puce   | `parseInkigayoPostLineup` et `cleanUnmatchedName` testés avec le vrai texte                                                               |
| Un nom tout en coréen recevait les fans Deezer d'un autre                                 | Réduit aux lettres latines, il devenait vide, et « vide » égalait tous les noms coréens | `deezerFans` rend zéro. Sans fiche Fandom, on ne compte aucun fan                                                                         |

## 2026-12-24 — Vérifier avec les yeux d'un visiteur

**Branche** : `feat/regard-visiteur`. Migration `0088_video_gone.sql` (appliquée).

| Erreur                                                                   | Cause                                                                                                   | Garde-fou                                                                                                                                                                                |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Artistes « ajoutés » que Rudy ne trouvait pas                            | Tous les contrôles lisaient la base avec tous les droits ; aucun ne regardait le site comme un visiteur | Contrôle quotidien `unseen_by_visitors` : clé publique, recherche par son nom pour tous ; pour les ajouts de 30 jours, la vraie page, l'image et un clip                                 |
| Un clip supprimé par son label laissait un cadre gris (« DEUS » de N-ID) | Une vidéo n'était lue qu'à son arrivée                                                                  | `syncDeadClips`, chaque nuit dans `recover-mvs` : tout le catalogue, environ 90 unités YouTube. Masque, et remontre si la vidéo revient. Refuse d'agir si plus de 3 % manquent d'un coup |

**Vérification** : les 331 artistes qui ont un clip se trouvent tous par leur nom. Pages lues en local : le bon nom, et 404 pour un inconnu.

**Sécurité** : `npm audit` signale 9 failles de lenteur dans `cheerio` et ses dépendances (HTML piégé). Aucune version corrigée de `cheerio` n'existe. Un seul fichier s'en sert, sur des pages que nous choisissons, hors de portée d'un visiteur. À mettre à jour dès qu'elle paraît.

## 2026-12-24 — Le nom d'un clip : la chanson, et rien d'autre

**Branche** : `feat/titres-de-clips`.

**Pourquoi** : retour de Rudy, capture à l'appui. Les titres sont trop longs, pleins de coréen et d'étiquettes ; les vidéos de performance font doublon avec le vrai clip.

**Quoi** : `lib/events/song-title.ts` réunit les règles de nettoyage. Partent : l'étiquette (« Official MV »), le groupe, les invités et producteurs, les sous-titres, les émojis, et le doublon coréen quand le titre donne aussi un nom latin. Reste la version (« JP Ver. »), qui distingue deux clips. Mesuré sur les 4 389 clips du site : 687 noms raccourcis, 518 mauvais avant, moins de 10 parmi les clips principaux après. 281 chansons n'ont de nom qu'en coréen : on le garde.

**Une chanson, une vignette** : 58 clips passés en « autre version » (japonais, vertical, selfie, chinois du même jour, même chanson avec un autre invité). Une vidéo de performance ne s'affiche sur la page du groupe que si la chanson n'a pas de clip, et une seule par chanson.

| Erreur                                                  | Cause                                                                                                         | Garde-fou                                                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Clips de SISTAR et de MONSTA X sur la page d'IVE        | `matchesGroup` cherchait « ive » n'importe où : « G**ive** It To Me », « Ann**ive**rsary »                    | Le nom se lit en mots entiers. Testé avec les vrais titres                                       |
| 14 clips d'un chanteur rwandais sur la page de Kevin    | La découverte acceptait une chaîne dont le nom **contient** celui de l'artiste : « Kevin Kade »               | `isChannelOf` exige le nom exact, à « Official » ou « Music » près. Testé                        |
| Compilation, coulisses, réactions affichées comme clips | Le filtre ne connaissait pas ces formats ; et 30 titres écrits en lettres coréennes détachées lui échappaient | Sept règles de plus, titre recollé (`NFC`) avant lecture. Contrôle quotidien `mv_title_rejected` |
| Titres à rallonge                                       | Chaque règle vivait dans une expression à part, ajoutée au fil des captures                                   | Contrôle quotidien `clumsy_song_names` : un nom trop long se voit dans `/admin/robots`           |
| Six robots se présentaient comme « Chrome 124 »         | Copié de module en module depuis le premier                                                                   | Une seule identité, `lib/user-agent.ts`. Contrat `robots.test.ts`                                |

**Base** : 57 vidéos masquées (rien de supprimé), chaîne « Kevin Kade » détachée.

**Suite** (`fix/pas-des-chansons`) : 13 autres masquées, qui ne sont pas des chansons (annonces de fan meeting, vœux de fin d'année, déballage, anniversaires). Quatre règles de plus dans le filtre.

## 2026-12-24 — Contrôle du soir : clips et teasers

**Branche** : `fix/chaine-morte`.

**Constat** (robot Clips, 19 h 33 JST, 1 min 20, `ok`) : 843 unités YouTube sur 10 000. BESTie reçoit 9 clips, ARISE 2, H1-KEY (ajoutée par Rudy à 17 h 54) les siens. Première lecture des teasers : 86 vus, 5 datés, 6 reliés à une sortie à venir (IU, NouerA, ONF, AtHeart, MODYSSEY, Baby DONT Cry). A2O LITE n'a publié aucun clip sur sa chaîne.

| Erreur                                                 | Cause                                                          | Garde-fou                                                                           |
| ------------------------------------------------------ | -------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| « Sans portrait » n'aurait rien proposé pour PINKVERSE | Deux chaînes lues d'un bloc : la morte (404) annulait la bonne | `whatAnswers` garde ce qui répond, et ne parle de panne que si tout est muet. Testé |

**Chaînes à revoir** : VVS (introuvable), TOZ, KYU et la seconde de PINKVERSE (sans vidéos). Suivies par le contrôle `stale_sources`.

## 2026-12-24 — Les 156 sans portrait : proposer, et laisser choisir

**Branche** : `feat/sans-portrait`. Migration `0087_photo_from_video.sql` (appliquée).

**Pourquoi** : Rudy demande s'il n'y a vraiment aucune solution. Environ 95 des 156 sont dans des groupes de 2025-2026, que Wikimedia n'a pas encore ; une trentaine sont des personnages virtuels ; Fandom refuse ses images.

**Mesuré** : sur 40 artistes, 37 ont une vidéo à leur nom sur la chaîne officielle de leur groupe, mais une vignette sur trois seulement montre la bonne personne. Un robot referait les faux visages du matin. En revanche, YouTube garde trois images extraites de chaque vidéo (`maxres1` à `maxres3`), sans texte par-dessus.

**Quoi** : `/admin/content`, rubrique « Sans portrait ». On ouvre un groupe, on touche une image de ses vidéos, on cadre, c'est en ligne. Ou « Ma photo », depuis le téléphone. La même fenêtre sert aux groupes invisibles et aux artistes trouvés par la recherche.

| Erreur                                               | Cause                                                                                       | Garde-fou                                                                          |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| « Colle l'adresse d'une image » échouait avec Fandom | C'est notre serveur qui va chercher l'image, et Fandom le refuse : le conseil était mauvais | L'envoi depuis l'appareil ne dépend d'aucun site ; les textes d'aide sont corrigés |

**Décisions**

- Un portrait tiré d'une vidéo garde le lien vers elle, en bas de la page de l'artiste. La base l'exige.
- Un portrait choisi à la main n'est jamais remplacé par un robot.
- Coût : cinq unités YouTube par groupe ouvert, sur 10 000 par jour.

## 2026-12-24 — Premier passage des portraits libres

**Branche** : `fix/jpeg-imparfait`.

**Constat** (robot Images lancé par Rudy à 16 h 23, 1 min 40, statut `ok`) : 60 portraits libres, 9 repris d'une autre fiche, 63 fausses photos retirées, 1 échec. BESTie est visible avec ses quatre portraits.

| Erreur                                             | Cause                                                                                         | Garde-fou                                                                 |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Portrait de Jeongwoo (Treasure) refusé             | `sharp` rejette par défaut un JPEG au moindre défaut d'écriture, que les navigateurs tolèrent | `failOn: 'error'`, testé avec le même défaut                              |
| Une photo illisible aurait sonné l'alerte par jour | Un seul échec sans autre ajout suffisait à dégrader le passage                                | `portraitsBroken` : cinq échecs et aucun succès, comme pour Fandom. Testé |

## 2026-12-24 — La cause des doublons, dans l'autre robot aussi

**Branche** : `fix/doublons-veille`.

- **Même cause ailleurs** : `roster-watch`, qui complète chaque jour les groupes tout juste débutés, comparait lui aussi les noms lettre pour lettre. Il utilise maintenant `samePersonInGroup`. Garde-fou : un test, et le contrôle quotidien `members_listed_twice`.
- **Supprimés** (accord de Rudy, confirmé dans Supabase) : « Sakurada Kenshin » et « Jeon Min Wook » (CLOSE YOUR EYES), « Honda, Hitomi » (SAY MY NAME). Ni clip ni bias rattaché. Restent Kenshin, J-MIN et Hitomi.

## 2026-12-24 — Des portraits libres, et chacun le sien

**Branche** : `feat/portraits-commons`. Migration `0086_photo_credit.sql` (appliquée).

**Pourquoi** : Fandom refuse ses images. En cherchant qui n'avait pas de portrait, on a trouvé pire : **134 fiches montraient quelqu'un d'autre** (Rosé avec un fichier au nom de Jennie, Hyeju et ViVi avec la photo de Hyunjin, six NCT 127 avec la même photo de groupe).

**Quoi**

- `lib/images/commons.ts` : Wikidata dit qui est membre du groupe (par identifiant Spotify ou YouTube, jamais par nom), Wikimedia Commons donne la photo, l'auteur, la licence. Nouveau service `query-next.wikidata.org` : l'ancien ferme en juin 2027.
- `lib/images/fill-portraits.ts`, dernière étape du robot Images : reprendre le portrait que la personne a dans un autre groupe, sinon Commons, sinon retirer la fausse photo.
- `<PhotoCredit>` en bas de chaque page d'artiste ; une ligne sur la page « À propos ».

| Erreur                                       | Cause                                                                                                             | Garde-fou                                                                     |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Le visage d'un autre sur 134 fiches          | On prenait l'image « principale » de la page Fandom sans lire le nom du fichier ; et rien ne nettoyait l'existant | `showsPerson` avant chaque écriture, contrôle quotidien `members_wrong_photo` |
| Kenshin et Hitomi en double dans leur groupe | MusicBrainz donne « Sakurada Kenshin », Fandom « Kenshin » : deux noms, deux fiches                               | `samePersonInGroup` à l'ajout, contrôle quotidien `members_listed_twice`      |
| BESTie sans image                            | Seule la chaîne 1theK, partagée, était reliée                                                                     | Sa chaîne officielle, trouvée par Wikidata, est branchée                      |

**Vérification** : répétition à blanc sur les 1 525 fiches en ligne. 58 portraits libres (tous CC BY ou CC BY-SA), 5 repris, 65 fausses photos à retirer. Les 58 regardés un par un. Chaque test échoue sans sa correction.

**Décisions**

- Sans portrait à elle, une personne affiche son initiale. Un faux visage est pire qu'aucun.
- La base refuse une photo libre sans crédit, et un crédit sans photo libre.
- Écartés : TMDB (compte et clé obligatoires, droits des photos flous), kpopping et dbkpop (refusent les robots).
- Données : huit membres de sous-unités reliés à leur fiche (ARIA, NCT JNJM, QQQ), huit noms remis à l'endroit (« Kang, Min-seo » → « Kang Minseo »).

## 2026-12-24 — Premiers passages après les corrections du matin

**Branche** : `fix/refus-fandom`.

**Constat** (robots de 12 h 28 et 13 h 29, JST)

- A2O LITE est entrée d'elle-même (608 000 abonnés, contre 1 340 à sa découverte), avec oftheblue et ARISE. A2O SOUL et N.TOP ont leur image. Kpop Wiki : 197 concerts et 20 sorties, sans doublon.
- Les photos échouent toutes pour une raison enfin connue : **Fandom répond 403** à notre robot sur ses images. On ne contourne pas.

| Erreur                                            | Cause                                             | Garde-fou                                                                        |
| ------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------- |
| Le robot Images aurait sonné l'alerte chaque jour | Un refus était compté comme une panne             | `refused`, à part : cinq refus et il cesse de demander jusqu'au lendemain. Testé |
| N.TOP encore à trier alors qu'il est sur le site  | Deux files d'attente, l'ajout n'en fermait qu'une | `closeQueues` ferme les deux. Testé                                              |

**À décider** : une autre source de portraits (voir BACKLOG).

## 2026-12-24 — Comprendre chaque erreur, et l'empêcher de revenir

**Branche** : `fix/garde-fous`. Migration `0085_close_suggestions.sql` (appliquée).

**Pourquoi** : Rudy demande que chaque erreur corrigée soit aussi expliquée et prévenue. Repasse sur celles du jour ; règle ajoutée à `CLAUDE.md`.

| Erreur                                         | Cause                                                                                                                                   | Garde-fou                                                                               |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| « 31 » au lieu de « Jennie — 31 »              | Une soliste a le nom de son « groupe », que l'affichage retire des titres. Déjà corrigé une fois, mais le test s'arrêtait avant l'écran | Contrat `birthday-names`, qui lit l'écran et l'agenda                                   |
| « Jennie — Jennie — 31 » dans l'agenda exporté | Même cause, trouvée en la cherchant ailleurs                                                                                            | Le même contrat                                                                         |
| Artistes ajoutés introuvables                  | L'administration annonçait un succès sans le vérifier, et l'image arrivait le lendemain                                                 | Image cherchée à l'ajout, testée sur les cas réels ; liste « Ajoutés, mais invisibles » |
| Lee Know disparu de Stray Kids                 | Sa fiche de groupe renvoyait vers une fiche solo non publiée                                                                            | Contrôle quotidien `people_hidden_by_solo`                                              |
| A2O LITE absente pendant deux mois             | Jugée une seule fois, la veille de ses débuts, puis écartée par un nettoyage automatique                                                | Audience relue chaque jour (`whoGrew`, testé) ; contrat `no-silent-dismissal`           |
| Clips de solistes invisibles                   | La promotion en soliste gardait l'étiquette « clip d'un membre »                                                                        | Étiquette changée à la promotion ; contrôle quotidien `hidden_solo_clips`               |

**Aussi** : `event_suggestions` et `artist_suggestions` ne sont plus ouvertes en écriture.

## 2026-12-24 — Artistes ajoutés introuvables, et une vraie page pour chaque membre

**Branche** : `fix/ajouts`.

**Le problème** : Rudy ajoute A2O SOUL, N.TOP, BESTie et Lee Know. L'administration annonce « est sur KStage », la recherche ne trouve rien. Un groupe sans image n'est pas publié (0079), Fandom refuse ses images au robot, et l'image de secours n'arrivait qu'au passage du lendemain. Pire pour Lee Know : sa fiche solo, invisible, cachait aussi le membre de Stray Kids.

**Quoi**

- L'image est cherchée au moment de l'ajout (`images/first-image.ts`) : la photo dans le groupe d'origine, puis Spotify, puis l'avatar de sa propre chaîne YouTube. Jamais une recherche par nom : un homonyme gagnerait.
- L'administration dit la vérité, et liste « Ajoutés, mais invisibles » avec de quoi coller une image. Une image posée à la main n'est plus remplacée par les robots.
- Écarter se confirme et s'annule. Les écartés vus dans une émission ce mois-ci restent consultables.

**A2O LITE manquait depuis octobre.** Repérée la veille de ses débuts avec 1 340 abonnés, jugée trop petite, puis écartée d'office au bout de 30 jours. Plus rien n'est écarté tout seul : une ligne ancienne ne s'affiche plus, mais son audience est relue chaque jour (1 unité YouTube pour 50) et elle entre d'elle-même si elle grandit.

**Pages des membres** : la personne d'abord (grand portrait, groupe à un clic, âge, décompte avant l'anniversaire, signe, maknae), les clips qui la créditent, puis son groupe. Le bias se choisit depuis la page. Le cadre jaune est remplacé par une ligne sous le nom, et le bias passe en tête.

**Aussi** : « Jennie — 31 » avait perdu son nom (une soliste porte le nom de son « groupe »). « Sous les projecteurs » affiche le titre de ce qui sort. Dix clips de solistes, classés « clip d'un membre » avant leur promotion, étaient invisibles sur leur propre page.

## 2026-12-24 — Administration : quatre pages au lieu de dix

**Branche** : `feat/admin`.

**Pourquoi** : dix onglets, moitié anglais moitié français, dont deux vides depuis toujours. Rien ne disait par quoi commencer.

**Quoi**

- **À faire** (`/admin`) : seulement ce qui attend une décision. Une rubrique vide ne s'affiche pas. En haut, une ligne dit si les robots tournent.
- **Contenu** : une seule recherche pour un groupe, un artiste ou un titre. On y corrige un titre, on masque un événement, on change une photo ou un bandeau.
- **Robots** : huit robots au lieu de quatorze sources, avec leur état, ce que chacun a rapporté et un bouton. Dessous, les données à compléter, rangées selon qui peut agir : un robot, toi, le temps, ou une séance de code.
- **Chiffres** : comptes, usage, parcours d'un visiteur, recherches sans résultat.

**Décisions**

- Trier plusieurs artistes : un appel par artiste, l'un après l'autre. Plus de limite à cinq, et un échec n'arrête pas les suivants.
- « En panne » se mérite : toutes les sources d'un robot ont échoué, ou une source indispensable est muette depuis deux passages. Le reste est « à surveiller » (`lib/monitoring/robots.ts`, testé).
- Les lectures de l'administration sont sorties des fichiers `'use server'` : une fonction qui lit n'a pas à être appelable de l'extérieur.
- Supprimés : les propositions d'événements et d'artistes (formulaire retiré depuis longtemps). Les signalements n'apparaissent que s'il y en a.

## 2026-12-24 — « Un avis ? » sans compte

**Branche** : `feat/avis`. Migration `0084_feedback_without_account.sql` (appliquée).

**Pourquoi** : aucun message reçu en cinq mois. La fenêtre laissait écrire, puis refusait l'envoi à qui n'était pas connecté. Les choix « Idée / Bug / Donnée » ne parlaient qu'à un développeur.

**Quoi**

- Trois sujets en toutes lettres, chacun avec un exemple. Le message ne s'ouvre qu'après avoir choisi.
- L'envoi marche sans compte. La page concernée est affichée, et on peut la retirer.
- « Une erreur sur cette page ? » sur les groupes, artistes, épisodes et concerts : sujet et page déjà remplis.
- Un envoi raté ne fait plus perdre le message.

**Anti-spam** : 3 messages par jour et par expéditeur, 50 par jour en tout, comptés et écrits d'un seul geste dans la base. L'expéditeur est une empreinte de l'adresse réseau (clé secrète + date) qui s'efface après 24 h, et la fonction n'est appelable que par le serveur. S'y ajoute un champ piège pour les robots. Page de confidentialité à jour.

## 2026-12-24 — Le site en japonais

**Branche** : `feat/japonais`. Migration `0083_locale_japanese.sql` (appliquée).

**Quoi** : les 650 textes, les dates (« 12月24日 », « 毎週水曜日 »), les notifications, l'agenda et les pages légales. Un navigateur en japonais l'affiche tout seul ; sinon, menu des langues en haut.

- Vocabulaire des fans plutôt que mot à mot : カムバック, 推し (bias), 音楽番組 (émission), 総集編 (best of). Noms d'artistes et titres inchangés.
- `Intl` donne le nom officiel des pays (« 中華人民共和国香港特別行政区 ») : trois noms courants sont écrits à la main dans `country.ts`.
- Les polices du site sont latines : le téléphone fournit la sienne, et les titres se coupent entre deux groupes de mots.
- **À faire relire** par quelqu'un dont c'est la langue, en priorité l'accueil, le calendrier et les notifications.

## 2026-12-24 — Émissions : pauses, best of, et un programme qui n'était pas le bon

**Branche** : `feat/emissions`. Migration `0082_show_best_of.sql`.

**Ce que la page ne disait pas** : toutes les émissions sont en pause en fin d'année, les programmes ne sortent que la veille (deux ou trois jours avant pour le week-end), et certains épisodes sont des best of sans aucun passage. D'où l'impression de trous. `/shows` commence maintenant par « Prochains épisodes », et chaque épisode vide dit pourquoi.

**Trois vraies erreurs**

- **M Countdown affichait le programme de la semaine passée** du vendredi au mercredi. Sa page n'a pas de date, on reportait donc l'ancien programme sur l'épisode suivant. Le 17 septembre a gardé les 17 artistes du 10, le 29 octobre neuf de ceux du 22. `leftover.ts` compare au dernier épisode et écarte ce qui se répète.
- **M Countdown #951 manquait** : ce spécial (« PLAY FESTA ») passait un mercredi, et la récolte n'acceptait que le jeudi. Un titre qui porte un numéro d'épisode est désormais accepté un autre jour.
- **Show Champion n'était connu qu'après coup.** Le diffuseur publie son programme la veille sur `m.mbcplus.com` (`robots.txt` ouvert) : c'est la nouvelle source. Elle annonce aussi les best of.

**Au passage** : la page d'un épisode liste d'abord ceux qui sont passés, et ne répète plus tous les noms sous le titre.

## 2026-12-24 — La page Groupes, et une règle simple pour « Sous les projecteurs »

**Branche** : `feat/page-groupes`.

**Page Groupes** : chercher, mes groupes, les sorties du moment, puis tout l'annuaire. La recherche était sous le classement, et mes groupes affichés deux fois (en grand au centre, en liste à gauche). Pendant une recherche, il ne reste que les résultats, groupes et solistes ensemble. Tri par défaut : les plus suivis d'abord, au lieu de &TEAM, 1VERSE, 8TURN.

**« Sous les projecteurs »** : les artistes qui sortent quelque chose (14 jours passés, 21 à venir), du plus suivi au moins suivi sur YouTube. La phrase est écrite sur la page. L'ancien calcul ignorait la notoriété : BEGRITZ était dans le top 5. Plus de numéros : c'est une sélection, pas un classement.

**Erreur corrigée** : la « popularité » d'un groupe prenait sa plus grosse chaîne, label compris. Les 19 groupes de HYBE LABELS avaient 83 millions d'abonnés chacun. `fansByGroup` ignore les chaînes partagées ; la recherche et l'accueil en profitent.

## 2026-12-24 — Retour, menu, profil et photos

**Branche** : `feat/navigation`. Retours de Rudy après un tour du site.

**Header**

- **Une flèche retour**, au même endroit sur toutes les pages sauf les cinq onglets (`header-back.tsx`). Elle remplace celles posées sur le groupe, le clip et l'épisode. Arrivé de l'extérieur, elle mène à la liste (un groupe → `/groups`).
- **La langue** quitte le pied de page pour un menu. Pas de drapeaux : une langue n'est pas un pays, et Windows ne les dessine pas.
- **Téléphone** : la recherche était là deux fois, dont une réduite à « G… ». Elle ne reste que dans la barre du bas. Un menu ouvre Émissions, Concerts et Comebacks, qui n'étaient accessibles que par le pied de page.
- Ces menus utilisent l'élément `popover` du navigateur : aucune bibliothèque de plus à charger.

**Profil** : la page attendait 1 500 membres et 349 groupes, pour des sélecteurs qu'on n'ouvre presque jamais. Ils se chargent à l'ouverture (`/api/picker`). Chaque bloc s'affiche dès qu'il est prêt.

**Photos des groupes** : elles se chargent environ trois écrans à l'avance, deux fois moins lourdes, et la couleur du groupe tient la place en attendant.

**Installation** : proposée dans les réglages et plus sur l'accueil. L'événement du navigateur ne part qu'une fois, le layout le garde de côté (`install-listener.tsx`).

## 2026-12-24 — Clips : seulement de vrais MV

**Branche** : `feat/vrais-clips`.

**Pourquoi** : 11 des 24 premiers clips affichés n'en étaient pas. Depuis le 21 août, une « Performance Video » devenait le clip de sa chanson quand celle-ci n'avait pas de MV : 510 vidéos sur 3 599, dont des reprises (8TURN qui danse sur CORTIS).

**Quoi** : ces vidéos sortent de Clips, de l'accueil, du calendrier, de la recherche et des notifications. Elles restent sur la page du groupe, dans « Performance videos ». Règle : `SCRAPING.md §8`.

**En base** : `mv_kind` passé à `performance` pour ces vidéos, et quatre émissions ou coulisses masquées. Rien de supprimé.

**Au passage** : les notifications et l'image de partage d'un groupe ne regardaient pas `mv_kind`, elles pouvaient annoncer un remix.

## 2026-12-24 — Le site en français

**Branche** : `feat/francais`. Migration `0081_profiles_locale.sql` (appliquée).

**Quoi** : environ 550 textes, les dates (« J-18 », « 24 déc. »), les notifications, l'agenda abonné, l'e-mail de bienvenue et les pages légales. Les noms de groupes et les titres ne bougent pas.

- **Quelle langue ?** Celle du navigateur, puis le choix fait en bas de page (cookie `locale`). Les notifications partent sans navigateur : elles suivent `profiles.locale`, notée quand on les active.
- **Où ?** Le texte anglais reste dans le code et sert de clé ; `src/lib/i18n/fr.ts` contient tout le français. Mode d'emploi : `CODE_GUIDE.md §4`.

**Décisions**

- Pas de `next-intl` : il demande d'inventer un nom pour chaque texte (`home.nextComeback`) et alourdit chaque page. Ici le code reste lisible, et TypeScript refuse un texte sans traduction.
- Les textes français (14 Ko) ne sont téléchargés que par les francophones.
- Pas d'adresses `/fr/…` : Google continue de ne voir que l'anglais. À revoir si le trafic français compte.
- Tutoiement. « Drops » devient « Clips », « stage » devient « passage ». « Comeback », « bias » et « teaser » restent.

**Vérification** : 18 pages ouvertes dans les deux langues et comparées texte par texte, aucun oubli hors noms propres. Codes 404 conservés. Deux tests gardent la suite : aucun texte en dur, aucune traduction inutile.

**Au passage** : code mort retiré (`TypeBadge`, `RecentComebacksBlock`, `splitUpcoming…`, `capLaterEvents`, `validateCredentials`).

## 2026-12-24 — L'accueil en trois blocs, et l'affiche

**Branche** : `feat/accueil`.

**Pourquoi** : l'accueil empilait huit blocs au même format (petite image, une ligne de texte). L'impression de vide venait de là, pas d'un manque de contenu.

**Quoi**

- **L'affiche** (`components/events/poster.tsx`) : une grande image et le « D-18 » du fandom en très gros. Le jour même, il devient une horloge. Image : le teaser de la sortie, sinon le dernier clip du groupe. Rien d'annoncé : le dernier clip des groupes suivis prend la place, l'affiche n'est donc jamais vide.
- **Your week** : les 7 prochains jours, date en grand. Une semaine creuse est complétée par la suite.
- **Fresh drops** : les derniers clips, ceux des groupes suivis d'abord.
- Les groupes suivis deviennent une rangée de portraits. Un anneau signale ceux qui ont quelque chose cette semaine.
- Pages de groupe et de soliste : même affiche en tête. Le clip à l'affiche n'est pas répété dans la grille.

**Correctif** (`fix/affiche-immediate`) : le texte de l'affiche est visible dès le premier affichage. Il apparaissait en fondu, donc une demi-seconde trop tard.

**Retiré de l'accueil** : bandeau défilant, « Just announced » (reste sur le calendrier), anniversaires des autres groupes, mini-calendrier de sept cases, créneaux d'émissions sans programme. Un passage en music show ne prend plus la place du comeback.

**Vérification** : téléphone et ordinateur, deux thèmes, les trois variantes de l'affiche, accessibilité sans défaut, décalage de page ≤ 0,006.

## 2026-12-24 — Les teasers annoncent les sorties

**Branche** : `feat/teasers`.

**Pourquoi** : 2 sorties à venir pour 349 groupes. Le robot lisait les teasers des chaînes officielles chaque jour et les jetait, alors que six sur dix donnent la date.

**Quoi** : voir `SCRAPING.md §2`. Une sortie annoncée par un teaser entre au calendrier ; une sortie déjà connue reçoit son heure exacte et un lien vers le teaser.

**Vérification** : lecteur essayé sur 60 vrais titres et 25 vrais formats de date, chaîne complète jouée sur une fausse base. Premier passage réel : 24/12 à 19 h (Tokyo).

## 2026-12-24 — Commentaires et notes cachés

**Branche** : `feat/sans-communaute`.

**Pourquoi** : 0 commentaire et 3 notes en base. Une zone de discussion vide donne l'impression d'un site abandonné. Décision de Rudy : on rouvrira quand il y aura du passage.

**Quoi** : un seul interrupteur, `COMMUNITY_OPEN` dans `src/lib/features.ts`. Fermé, les requêtes ne partent plus et les blocs disparaissent (page du clip, épisodes, Drops, accueil, profil). Aucune suppression, ni code ni données. Les likes restent : ils servent à retrouver ses clips.

**À la place, sur la page d'un clip**

- « On music shows » : les scènes du mois qui suit la sortie. 45 % des clips des six derniers mois en ont.
- « Released around the same time » : quatre clips d'autres groupes, les plus proches en date.

**Décidé aussi** : les music shows restent en ligne et le robot continue, mais on n'y ajoute plus rien. Si une source meurt, on accepte le trou.

## 2026-12-24 — Changements de page et recherche instantanés

**Branche** : `perf/navigation`.

**Constat, mesuré depuis Tokyo** : le serveur et la base sont à Paris, donc chaque page coûte au moins 280 ms d'aller-retour, puis 0,4 à 1,3 s en tout. Le poids des pages (13 à 40 Ko compressés) et le démarrage à froid (+40 ms) ne sont pas en cause.

**Quoi**

- Les onglets du menu se chargent en entier d'avance (`prefetch`), et une page vue il y a moins de 2 min se rouvre sans redemander au serveur (`staleTimes`). Suivre un groupe vide ce cache : vérifié.
- `InstantNavigation` : à la souris, une page se charge au survol. Une page de chaque sorte se charge en arrière-plan, ce qui évite un aller-retour à la première ouverture. Si ça tarde, une barre s'affiche en haut.
- `components/ui/link.tsx` remplace `next/link` partout (règle ESLint) : Next interrogeait le serveur pour chaque lien visible, 35 fois sur l'accueil, sans rien accélérer ici.
- Recherche mobile : les groupes sont filtrés dans le navigateur, comme déjà sur ordinateur.
- Calendrier : le mois est gardé 15 min côté serveur. Il attendait trois requêtes à la suite, dont une avec 250 identifiants.
- Défilement : plus de flou d'arrière-plan (un par tuile sur `/groups`), jours du calendrier dessinés à l'approche, hauteur des tuiles réservée.

**Mesures** (téléphone simulé, processeur bridé ×4, 250 ms de latence, 400 ms pour la recherche)

| Action                            | Avant        | Après        |
| --------------------------------- | ------------ | ------------ |
| Onglet, première visite           | 420 à 783 ms | 185 à 357 ms |
| Onglet déjà vu                    | 398 à 438 ms | 141 à 198 ms |
| Premier groupe ouvert             | 719 ms       | 421 à 467 ms |
| Premier résultat de recherche     | environ 1 s  | 16 ms        |
| Images lentes en défilant /groups | 43           | 12           |

**Essayé puis abandonné** : charger la fenêtre Feedback au clic. 0 Ko gagné, son code est partagé avec le menu du compte.

**Écarté** : `cacheComponents` (coquille des pages servie depuis Tokyo). C'est le vrai remède à la distance, mais il demande de reprendre chaque page. Déplacer la base au Japon ralentirait l'Europe.

## 2026-12-23 (nuit) — Premiers retours de Rudy sur téléphone

**Branche** : `fix/retours-rudy`.

**Clips en double** : la page d'un groupe montrait le clip ET sa Performance Video sous le même titre, et les remix à part (aespa « LEMONADE » : 4 vignettes). Désormais une chanson = une vignette ; les autres vidéos sont sous « Other versions » sur la page du clip. 151 clips reclassés. À l'inverse, 37 chansons n'apparaissaient nulle part, toutes leurs vidéos étant des « Korean Ver. » (EXO « Growl », NCT 127 « Regular », SEVENTEEN « Blue ») : elles reviennent. L'accueil mobile montrait aussi les mêmes clips deux fois (« Fresh drops » puis « Recent comebacks ») : le second bloc devient « Just announced ».

**Artistes sans image** : règle posée dans la base (migration 0079, RLS) : pas d'image, pas de publication. 8 groupes ont reçu l'avatar de leur chaîne YouTube officielle, 4 sont masqués en attendant. Le robot pose et suit ces avatars. Un membre sans photo s'affiche par son nom, plus par une case vide.

**Zoom sur iPhone** : iOS zoome sur tout champ de moins de 16 px et reste zoomé. Une règle globale pour les écrans tactiles.

**Anniversaires** : même ligne partout, avec le visage du membre, le gâteau et la date. Le clic mène à sa page.

**Mots de passe** : 15 caractères, plus de majuscule ni de chiffre obligatoires (NIST SP 800-63B-4).

## 2026-12-23 (nuit) — 258 passages de music show avaient disparu

**Branche** : `fix/passages-disparus`.

**Cause** : le robot relisait les 250 dernières vidéos de chaque chaîne. Quand un épisode sortait de cette fenêtre, ses passages perdaient leur preuve et devenaient « non confirmés », donc invisibles sur les pages. Tous avaient pourtant leur vidéo en base (TWICE, Music Core du 28/11).

**Quoi** : une preuve ne se perd plus (`nextLineupState`), on ne conclut qu'après avoir lu l'épisode en entier, et la lecture couvre les 28 jours. Une émission sans aucune vidéo après 3 jours n'affiche plus « Video soon ». Données corrigées.

**Music Core du 19/12** : bilan de l'année fait d'archives, pas de nouvelle scène ([Nate](https://news.nate.com/view/20261219n05933)). Ses 16 passages sont masqués.

## 2026-12-23 (soir) — Un calendrier personnel sans créer de compte

**Branche** : `feat/suivre-sans-compte`.

**Pourquoi** : tout cœur cliqué sans compte menait à `/login`. Le visiteur devait s'inscrire avant de voir à quoi sert l'app.

**Quoi** : la landing mène au choix des groupes, puis directement à l'accueil personnel. Les groupes vivent dans un cookie (60 maximum), lu par le serveur. À l'inscription ou à la connexion, ils sont versés dans le compte. Sur l'accueil, une carte propose l'étape suivante : créer un compte, puis activer les rappels ; « Not now » la range un mois. Sur iPhone, elle explique l'installation. La cloche mène droit aux réglages de notifications.

**Un cookie, pas `localStorage`** : le serveur doit connaître les groupes pour construire la page. Contenu revalidé à chaque lecture, puisque modifiable par le visiteur.

**Corrigé au passage** : « My groups » du calendrier figeait la liste du jour, un groupe suivi ensuite n'y apparaissait pas. Erreur d'hydratation du filtre quand un choix était mémorisé. La colonne de gauche décalait la page en arrivant (CLS 0,12 → 0). Sur ordinateur, le filtre par groupe manquait aux visiteurs sans compte.

**Vérification** : parcours complet au navigateur (mobile et ordinateur, build de prod, faux backend), cookie trafiqué, axe WCAG 2.2 AA sur 8 pages × 2 thèmes × 2 largeurs, avec et sans groupes.

## 2026-12-23 (soir) — Inscription plus courte, mots de passe mieux protégés

**Branche** : `feat/inscription-courte`.

**Bug trouvé** : personne ne voyait l'étape « activer les notifications » de l'inscription. Enregistrer ses groupes recharge `/onboarding`, qui renvoyait à l'accueil dès qu'un groupe était suivi. Une cause probable des 0 abonnés push. Reproduit en local, corrigé, testé.

**Inscription** : 3 champs au lieu de 4. « Confirm password » évitait les fautes de frappe ; l'œil d'affichage le fait mieux. Le formulaire garde pseudo et email après une erreur (React vidait tout). `?next=` ramène à la page de départ, y compris après Google, Discord ou le code par mail.

**Sécurité** : un mot de passe déjà paru dans une fuite est refusé (Pwned Passwords, seuls 5 caractères de son empreinte sortent du serveur). La même option chez Supabase est payante. Changer de mot de passe déconnecte les autres appareils. `safeNextPath` bloque les redirections vers un autre site.

**Décision** : règles majuscule + chiffre conservées pour l'instant (cf. BACKLOG).

## 2026-12-23 (soir) — Grand nettoyage : clips en double, faux passages, titres

**Branche** : `fix/mv-doublons`. Mesuré sur les 3 791 clips et les épisodes réels de la base.

**Clips** : une chanson avait plusieurs clips « principaux ». 47 Performance Videos et 14 versions alternatives reclassées, 16 reposts masqués. Cause : la comparaison se faisait à l'arrivée, sur un titre identique ; une Performance Video sortie avant son MV restait principale. `mv-reconcile.ts` repasse chaque jour sur les 60 derniers jours.

**Titres** : 51 affichaient encore le nom coréen de l'artiste (« 콜드 - ICY » → « ICY »).

**Music shows** : 56 faux passages masqués. 52 venaient d'un lineup de septembre redaté pendant Chuseok, alors que Music Bank et Music Core n'avaient pas d'émission (Wikipedia). 4 étaient des « best of » de Show Champion : « 하이라이트 » était pris pour le groupe Highlight. Jours sans émission ajoutés à `show_preemptions`.

**`/shows`** : cinq derniers épisodes par émission, les autres se déplient.

**Tout est réversible** : `hidden` et `mv_kind`, aucune suppression.

**M Countdown** : aucun épisode depuis fin octobre, c'est normal — l'émission s'est arrêtée avant les MAMA et reprend en janvier.

## 2026-12-23 (soir) — Les tâches automatiques ne tournaient plus à l'heure

**Branche** : `fix/crons-a-l-heure`.

**Constat** (mesuré dans `scrape_log`) : GitHub lançait nos tâches à l'heure jusqu'en octobre, puis avec 8 h de retard en moyenne en novembre et 11 h en décembre (jusqu'à 23 h). Le digest et les rappels « jour J » partaient donc le lendemain. Rien ne le signalait : chaque run finissait `ok`.

**Quoi** : planification dans `vercel.json` (100 tâches par projet sur Hobby, contre 2 quand on l'avait quittée), GitHub gardé pour `monitor` et le lancement à la main. Bouton « Lancer une tâche » pour chaque scraper dans `/admin/health`. Test de contrat : route existante, une fois par jour au plus, notifications après YouTube.

**À vérifier** le 2026-12-24 : `scrape_log` doit montrer des runs dans l'heure prévue.

## 2026-12-23 (soir) — Photos de membres gelées depuis le 12 septembre

**Branche** : `fix/photos-gelees`.

**Constat** : aucun fichier image enregistré depuis le 2026-09-11. Chaque téléchargement depuis static.wikia échoue (0 photo mise à jour en 14 semaines), et les 11 groupes créés depuis n'ont pas d'image. Le run restait `ok` : le seuil comparait les échecs aux 100 membres examinés, pas aux tentatives. Aucune requête n'atteint le Storage, donc la panne est au téléchargement ; le code HTTP exact n'était écrit nulle part.

**Quoi** : téléchargement avec un user-agent honnête, première erreur écrite dans `scrape_log`, run `partial` quand aucune tentative ne réussit.

**À vérifier** au prochain `refresh-images` : `details.photos.updated` > 0. Sinon `details.photos.firstError` donne la cause ; si Fandom refuse notre robot, ne pas contourner, changer de source.

## 2026-12-23 (nuit) — Passe design : lisible d'abord, moins « gabarit »

**Branche** : `feat/design-pass` (empilée sur `feat/comebacks-concerts`).

**Constat** : responsive sain, mais 38 textes de 9 px sur `/mvs`, des petites capitales espacées partout, et les tics des sites générés : dégradé violet → turquoise, halo, ombre lumineuse, pastille clignotante, mot en italique coloré.

**Quoi**

- **Typographie** : casse normale, 11 px minimum, titres de section à 13 px. Deux familles (Bricolage pour les titres, Geist pour le reste) au lieu de cinq.
- **Couleur** : pleine. Le dégradé n'existe plus ; un groupe sans photo a une initiale neutre.
- **Agenda du calendrier** : sorties, puis shows et concerts ; les anniversaires tiennent sur une ligne.
- **Lignes d'event** : sur téléphone, le type passe sous le titre, qui n'est plus tronqué. `EventCard` et `EventList` supprimés, une seule ligne partout.
- **Preuve sociale** : followers affichés à partir de 50, « Be the first to rate » retiré.
- **Vitesse perçue** : le pied de page sautait à l'arrivée du contenu (CLS 0,28 → 0,00 sur mobile).

**Vérification** : 1 048 tests, typage, lint, build. Captures 375, 820 et 1440 px en thème sombre et clair. axe (WCAG 2.2 AA) sans violation sur 7 pages, deux thèmes, deux largeurs.

**Décision ouverte** : la couleur de marque (violet `#7d7aff`) reste celle de beaucoup de sites générés. Choix de Rudy.

## 2026-12-23 (nuit) — Kpop Wiki, concerts, comebacks par mois

**Branche** : `feat/comebacks-concerts`. Migration **0078** à appliquer **avant** le merge.

**Quoi**

- **Source** : Kpop Wiki remplace dbkpop, qui a répondu 403 à notre robot au premier passage réel. Une sortie reportée suit désormais sa source.
- **`/concerts`** et **`/concerts/[pays]`** : dates, salles, par mois. Bloc « Tour dates » sur les pages groupe et soliste, type « Concert » dans le calendrier.
- **`/comebacks/[mois]`** : sorties et clips du mois, album et clip fondus en une ligne, mois vide non indexé.
- **Source affichée** à côté de chaque date de ces pages.

**Pourquoi** : 2 sorties à venir seulement en base, et « kpop comebacks january 2027 » est la recherche que nos concurrents captent.

**Vérification** : 1 049 tests, typage, lint, build. Parsers exécutés sur les vraies pages du wiki. Captures 375, 820 et 1440 px sur données factices. **Pas encore vérifié** : la lecture du wiki depuis Vercel.

**Décisions** : concerts exclus de l'accueil, du digest et de l'iCal (une tournée = 25 dates). Lien vers le wiki malgré la règle « jamais de lien vers une source » : sa licence l'exige ; Kpop Official reste nommé sans lien.

## 2026-12-23 (soir) — Audit complet, connexion Google/Discord, code rangé, calendrier rempli

**Branches** : `feat/oauth-login` → `refactor/lisibilite` → `feat/attractivite` (empilées, à merger dans cet ordre). Constats et priorités : `docs/AUDIT_2026-12-23.md`.

**Quoi**

- **Connexion externe** : Google, Discord, X. Boutons affichés seulement si Supabase déclare le service actif (`/auth/v1/settings`). Pseudo demandé à l'onboarding, jamais repris du nom fourni. Corrige aussi l'erreur Base UI du menu de déconnexion.
- **Code** : `createServiceClient` unique, champs de formulaire partagés, `health/checks.ts` découpé, composants rangés, règle ESLint « `lib` n'importe pas l'interface », dépendances runtime reclassées. Carte et exercices : `docs/CODE_GUIDE.md`.
- **Sources** : dbkpop en 3ᵉ source de comebacks (`SCRAPING.md §10`), migration 0077.
- **Site** : accueil pleine largeur avec les vraies données dans le héros ; music shows dans le header, vainqueurs dans l'index ; descriptions MV écrites par nous.

**Vérification** : 1 021 tests, typage, lint, build de production. Parcours OAuth complet joué dans un navigateur contre un faux serveur d'authentification (succès, refus, code invalide, service inconnu). `health/checks` : ancienne et nouvelle version comparées sur les mêmes données factices, rapport et requêtes identiques. **Pas encore vérifié** : la vraie connexion Google/Discord (identifiants à créer) et la lecture de dbkpop depuis Vercel (premier passage du cron).

**Décisions** : X codé mais laissé éteint (API payante) ; Apple écarté (99 $/an) ; scrapers de shows intouchés jusqu'à la reprise de janvier.

## 2026-12-23 — Reprise après quatre mois : domaine perdu, Next à jour, faux passages retirés

**Branche** : `chore/reprise-base-saine`.

**État trouvé** : les crons ont tourné seuls (6 510 events, 32 Mo sur 500), mais trois choses étaient cassées sans alerte.

**Quoi**

- **Domaine** : `kstage.app`, abandonné, a été réenregistré par un tiers le 2026-10-20 et redirige vers un site inconnu. `next.config` y envoyait tous les visiteurs de `kstage.vercel.app`. Retour à `kstage.vercel.app` partout ; contact sur `kstage.app@gmail.com`.
- **Dépendances** : Next 16.3.2 → 16.5.3 (plusieurs RCE critiques), tout le reste à jour dans ses plages. `npm audit` : 42 → 9 alertes. Les 9 restantes sont la chaîne cheerio (DoS), sans version corrigée ; elle ne lit que kpopofficial.com.
- **Music shows** (`SCRAPING.md §3.26`) : source primaire muette depuis le 2026-09-08 (adresse changée), 3 faux épisodes Music Bank en décembre, pauses de fin d'année lues à moitié, The Show promis chaque mardi.
- **Comebacks** : passage d'année corrigé (année affichée par kpopofficial, page Wikipedia de l'année suivante dès novembre).

**En base** : 21 passages Music Bank des 11, 18 et 25/12 masqués (`hidden`, réversible) ; 10 jours ajoutés à `show_preemptions` ; migration 0076.

**Vérification** : typage, lint, 1 008 tests, build de production. L'adresse carrd a été lue pendant la pause de fin d'année : les bandeaux sont au format attendu, mais **aucun lineup n'y figurait** — à contrôler à la reprise (Music Bank le 08/01, Inkigayo le 10/01).

**Décisions** : `SOURCE_URL` du carrd ne change pas (clé d'idempotence de tout l'historique), seule l'adresse lue change.

## 2026-08-25 (nuit) — Conformité Spotify : le rapport se trompait de violation

**Commit** : `3348933` → `25f723b`.

### J'ai lu les textes, pas le rapport

La prospection de sources affirmait que « ton pipeline est en infraction dès qu'il ré-héberge ». **C'est faux, et la vérification l'établit** : les 114 images du bucket sont des `group-photos/<slug>.webp` issues de **fandom** ; les 185 images Spotify sont des **hotlinks**. Rien de Spotify n'est stocké. L'article IV.3.1(a) — « you may not store, aggregate or create compilations or databases of Spotify Content » — n'est donc pas engagé.

C'est un rappel utile : un rapport d'agent, même détaillé et sourcé, se vérifie avant qu'on agisse dessus. Celui-ci désignait la mauvaise clause.

### La vraie violation, elle, était réelle

Les **Design Guidelines** sont sans ambiguïté sur l'artwork :

> « Artwork must be kept in its original form. » · « Don't crop the artwork in any way. »

Et les **Developer Terms IV.2.1(b)** autorisent nommément l'inverse :

> « You may adjust the size of metadata or cover art as necessary. »

Or `faceCrop` servait `c_fill,g_auto` — un recadrage — sur les 185 groupes dont l'`image_url` pointe sur `i.scdn.co`, et `groupBannerSrc` étirait ce carré en bandeau 3,2:1 pour **34** d'entre eux.

### Deux correctifs, l'un gratuit, l'autre assumé

- **`faceCrop` bascule en `c_fit` pour une source Spotify** — redimensionnement sans rognage — et garde `c_fill,g_auto` partout ailleurs (fandom, bucket, YouTube). Sur une image carrée dans une boîte carrée, c'est-à-dire **tous les avatars**, les deux rendus sont identiques : le correctif ne coûte rien visuellement là où il ne change rien juridiquement.
- **Plus de bandeau tiré d'un carré Spotify.** Il n'existe pas de version conforme d'un carré rendu en 3,2:1 : mieux vaut pas de bandeau. Les appelants savaient déjà gérer le `null` que la fonction renvoyait par ailleurs.

`isSpotifyImage` est ancré sur le **host**, jamais sur une sous-chaîne — `image_url` est alimenté par un scraper, et `https://attaquant.example/?x=i.scdn.co` passerait un `includes()`. Même classe de faille que `isOwnStorageUrl`, testée de la même façon (8 tests de contrat).

### Ce qui reste ouvert — et c'est une décision produit

Les guidelines exigent aussi que tout contenu Spotify affiché soit « accompanied by the Spotify brand ». Deux issues : coller un logo Spotify sur chaque avatar de groupe, dans chaque liste ; ou cesser d'afficher des images Spotify.

`scripts/roster/adopt-youtube-avatars.ts` prépare la seconde, vérifié à blanc : **129 des 185 images** remplaçables par l'avatar de la chaîne YouTube de l'artiste, pour **3 units**.

La garde est ce qui fait la valeur du script. Beaucoup de groupes sont scrapés depuis la chaîne de leur **label**, pas la leur — AKMU depuis YG ENTERTAINMENT, AB6IX depuis BRANDNEW MUSIC, EXO depuis SMTOWN, ITZY depuis JYP. Adopter cet avatar mettrait le logo du label en photo du groupe. **49 chaînes sont écartées à ce titre**, et 7 groupes n'ont pas de chaîne du tout.

Je ne l'ai pas lancé. Beaucoup d'avatars de chaînes officielles sont des **logos** plutôt que des photos : c'est un changement visuel sur la moitié du roster, et il appartient à Rudy de le vouloir.

### Décisions

- **Vérifier la clause, pas seulement l'alerte.** Le rapport pointait le stockage ; le problème était le recadrage. Agir sur le premier n'aurait rien corrigé et aurait cassé le bucket fandom.
- **Un correctif de conformité qui ne change rien à l'écran est un correctif gratuit** — le chercher avant d'accepter un compromis visuel.
- **Ne pas confondre conformité et refonte.** Le recadrage était à corriger sans discussion ; remplacer la moitié des images du roster est un choix produit, et se présente comme tel.

## 2026-08-25 (soir) — Les solistes : un détecteur, et 25 fiches qui naissent peuplées

**Commits** : `1d74cdb` → `2494957`, puis `a2f292e`.

### Le signal, et pourquoi Deezer n'en est pas un

kpop.fandom maintient `Category:Female soloists` et `Category:Male soloists` — 1 600 pages — et un membre y entre **sur sa propre page** dès qu'il sort en solo ; l'infobox porte alors `solo_debut`. C'est le seul signal de masse.

Deezer ne sert qu'à **trier**, jamais à découvrir : un soliste encore en groupe voit ses sorties créditées sous le groupe. Miyeon y compte 136 fans, contre 6 630 sous sa vraie fiche. Un gate d'admission fondé sur Deezer ne verra jamais passer un membre qui débute en solo.

### L'appariement se fait sur la date de naissance

Jamais sur le nom seul : « Soyeon » existe chez i-dle **et** LABOUM, « Jaehyun » sur 4 rows. La règle stricte — date **et** nom — rend **103 candidats** là où un appariement nom+groupe en rendait 142. C'est un choix assumé : la version large produisait des faux positifs qu'il fallait rattraper à la main, dont Minhee (CRAVITY) apparié à un homonyme né en 1991 — son `solo_debut` de 2009 aurait dû alerter, il avait 6 ans.

Corroboration incidente : le détecteur sort `ohmygirl-mimi`, solo du 20/08/2026. C'est exactement la vidéo « 미미 (오마이걸) 'Bish Bash Bosh' » que le run `aired-shows` avait captée la veille.

### Première vague : 25, choisies parce qu'elles naissent peuplées

Les events du groupe dont le titre nomme le membre **en mot entier** suivent la personne : **43 events déplacés, sans un seul appel YouTube**.

Promouvoir les 103 d'un coup aurait produit **77 pages vides** — exactement la « fiche bâclée » qu'on refuse — et 22 000 units d'enrichissement contre un quota de 10 000/jour. D'où les vagues, chacune enrichie avant la suivante.

Enrichissement de la vague : 4 660 units, 19 MV insérés, **zéro MV mal attribué** (contrôle mot-entier sur chaque insertion). État final vérifié en base : **25/25 avec events, 25/25 avec MV, 25/25 avec image**, 13/25 avec liens streaming.

### Structure

Les gardes vivaient dans le script unitaire ; le lot les aurait dupliquées, donc fait diverger. Elles sont extraites dans `src/lib/roster/promote-soloist.ts`, et les deux scripts l'appellent. Trois fichiers, une seule source de vérité :

- `detect-soloist-members.ts` — read-only, sort la liste ;
- `promote-member-to-soloist.ts` — un membre, à la main ;
- `promote-soloists-batch.ts` — la vague, triée par « déjà peuplée » d'abord.

`enrich-group-media` refuse désormais la découverte de chaîne pour un nom de moins de 4 caractères (`rm`, `jin`, `mj`, `q`) : la recherche retiendrait une chaîne étrangère et lui attribuerait tout son catalogue. Le backfill d'une source **déjà validée** reste permis.

### Deux gardes du dépôt ont fait leur travail

- Le contrat `events-hidden` a rattrapé **deux** `.from('events')` sans filtre. La lecture filtre maintenant `hidden` — un event masqué ne doit pas changer de fiche en silence — et l'`UPDATE`, qui est une écriture et non une surface, rejoint la liste d'exemptions prévue pour les writers.
- **La spec a11y a rattrapé une régression que j'avais introduite** : `opacity-60` sur la tuile d'un passage non diffusé faisait passer `text-muted-foreground` sous 4,5:1, sur `/show/inkigayo/2026-08-16` (7 non-confirmés). Corrigé pour deux raisons, pas une : le contraste, et le principe — une information ne doit jamais être portée par l'opacité **seule**. Le libellé dit l'état ; seule la vignette, décorative et `aria-hidden`, reste atténuée.

### Vérification

25 fiches en prod, `/artists/{rm,soyeon,mimi,bobby}` en 200 avec leurs clips, `/groups/{rm,soyeon}` en 307. 1 002 tests unitaires verts ; suite E2E complète rejouée **en mode CI local** (build de prod servi par `next start`) : 37 passed, 0 failed.

### Décisions

- **Une règle stricte qui trouve moins vaut mieux qu'une règle large qu'il faut corriger à la main.** 103 sûrs plutôt que 142 dont deux faux.
- **Une vague se choisit par ce qu'elle rend utile immédiatement**, pas par ordre alphabétique ni par audience : les fiches qui héritent d'events du groupe sont peuplées sans dépenser un seul appel.
- **Ne jamais dupliquer une garde entre deux appelants.** Un lot qui recopie les contrôles d'un script unitaire est un lot qui finira par en manquer un.

### Reste

77 candidats, et 1 refus légitime (Chaeyoung — slug déjà pris par une fiche solo existante, à promouvoir sous un slug désambiguïsé si besoin).

## 2026-08-25 (après-midi) — Une page de groupe n'affirme plus des passages qui n'ont pas eu lieu

**Commits** : `6b254c5` → `60d8f98`, puis le correctif `p-3opacity-60`. Migration 0075 appliquée.

### Le défaut

Deux chaînes écrivaient dans `events` sur la même clé sans se distinguer : `scrape-music-shows` insère les lineups **annoncés** (170 des 227 passages du dernier mois), `aired-shows` crée ceux que **prouve une vidéo** du diffuseur. Une fois en base, rien ne les séparait.

Cas de référence, vérifié en prod : M Countdown du 13/08, le spécial « Summer Camp », affichait **22 stages**. 12 créés le 21/08 par la preuve vidéo — tous en ont une. 10 insérés le 07/08 par l'annonce, **dont 9 sans aucune vidéo**. Et `/groups/kissoflife` liait **4 fois** vers ce passage qui n'a jamais eu lieu.

### Le calcul existait déjà, il n'avait nulle part où atterrir

`aired-lineups.ts` étape 5 produisait exactement ces ensembles à chaque run — et les poussait dans un log. La colonne `lineup_state` (`announced` / `aired` / `unconfirmed`) leur donne une destination.

**La preuve est `videosByGroup`, pas `stage_url`.** Sur 30 jours, 39 passages n'ont pas de `stage_url` mais seulement 30 n'ont aucune vidéo : les 9 autres sont bien passés, leur vidéo n'a simplement pas franchi le scoring ou la durée. Déduire l'état de `stage_url` aurait inventé 9 fantômes par mois.

### Trois gardes

- **Seuls les épisodes bien moissonnés concluent** (≥ 8 vidéos, ≥ 3 groupes reconnus). En dessous, on ne dégrade rien : les rows gardent leur état.
- **La colonne est nullable et rien n'est rétro-marqué.** Poser `announced` par défaut sur les 775 lignes existantes aurait affirmé ce qu'on n'a pas vérifié. `NULL` veut dire « pas évalué », et l'affichage le traite comme avant. Le remplissage vient de la preuve, jamais d'un `UPDATE` en masse.
- **Rien n'est jamais supprimé.** C'est la garantie demandée — « oui tant pis, au moins pour l'information ». Un passage requalifié reste en base et reste consultable ; il cesse seulement d'être présenté comme un fait.

### Affichage

- `getGroupStages` exclut les `unconfirmed`. Filtre en `.or('lineup_state.is.null,lineup_state.neq.unconfirmed')` et **non** `.neq` seul, qui exclut les NULL en SQL et aurait masqué les 617 passages non évalués.
- La page épisode distingue trois libellés là où « Stage video pending » couvrait deux réalités opposées, et son compteur ne les additionne plus.
- Le check santé lit la colonne au lieu du `details` du dernier run : un état **persistant**, pas le résidu d'une exécution.

### Vérification

Run `aired-shows` déclenché après déploiement : **58 lignes écrites**, `stateChanged` présent sur les 6 shows. En base : **133 `aired`, 28 `unconfirmed`, 617 non évalués**.

En prod :

- `/show/m-countdown/2026-08-13` → « **Stages — 13 · 9 announced, not aired** » (au lieu de « Stages — 22 »)
- `/groups/kissoflife` → **0 lien** vers cet épisode (4 avant)

Le premier déclenchement n'avait rien écrit : j'avais tapé l'endpoint une minute après le push, avant que Vercel n'ait déployé. La leçon vaut d'être notée — un `HTTP 200` ne prouve pas que c'est le nouveau code qui a répondu ; c'est la présence de `stateChanged` dans la réponse qui l'a prouvé.

Et le HTML de prod a révélé un défaut que les tests ne voyaient pas : `` `p-3${...}` `` produisait `p-3opacity-60`, une classe inexistante — le libellé s'affichait, l'atténuation non.

### Décisions

- **Une preuve doit désigner ce qu'elle prouve.** `stage_url` prouve qu'on a un lien vers la scène, pas que la scène a eu lieu. Les deux se ressemblent et diffèrent de 9 cas par mois.
- **NULL vaut mieux qu'une valeur par défaut plausible** sur une colonne d'état : il dit « pas évalué » là où `announced` aurait affirmé quelque chose.
- **Vérifier le HTML rendu, pas seulement la base.** Le filtre était bon, le compteur juste, et une classe CSS concaténée sans espace passait au travers des 1 002 tests.

## 2026-08-25 — Les crons : 88 % du quota YouTube partait en relecture, et mon correctif de la veille allait geler Spotify

**Commits** : `48c678d`, `5898eb6` → `532e241`, puis `f82a749` sur `main`. CI verte sur `532e241`.

### La mesure d'abord

`scrape_log.details` porte le décompte par source. Il suffisait de le lire.

| jour  | units | sources | vidéos relues | insérées | units sans aucun gain |
| ----- | ----- | ------- | ------------- | -------- | --------------------- |
| 24/08 | 1 370 | 352     | 40 277        | 52       | **1 209**             |
| 23/08 | 1 387 | 348     | 41 482        | 34       | **1 253**             |
| 21/08 | 1 372 | 342     | 42 602        | 3        | **1 360**             |
| 20/08 | 1 255 | 326     | 37 748        | **0**    | **1 255**             |

Environ **40 000 vidéos relues par jour** pour en retenir 52 au mieux. Le 20/08, 1 255 units pour zéro insertion.

### Trois causes, toutes dans le même fichier

1. **`channels.list` rappelé par source, chaque jour**, pour relire un `uploadsPlaylistId` qui ne change jamais : 351 units, un quart du run. L'appel coûte 1 unit **par appel**, pas par id, et en accepte 50. Vérifié sur les données de prod plutôt que sur la doc : `refresh_images` journalise `channels: 235` pour `units: 5`. Et les 355 sources ne pointent que **280 chaînes distinctes** → 6 appels suffisent.
2. **La pagination ne s'arrêtait jamais tôt** : toujours 2 pages, soit 100 vidéos, même quand la première n'en contenait aucune de nouvelle. 335 sources sur 351 payaient cette 2ᵉ page.
3. **`videos.list` payé AVANT le contrôle d'idempotence**, pour des vidéos déjà ingérées dont le `details` n'était même jamais lu — le skip précède son usage. 170 sources ont fait cet appel le 24/08, 7 ont produit un insert.

Attendu : **~1 370 → ~530 units/jour**.

La règle d'arrêt compare la plus ancienne vidéo de la page au MV le plus récent déjà en base : la preuve est donc toujours dans une page **déjà payée**, jamais une supposition. Elle ne s'arme que pour le run de routine — tout appelant qui passe `maxPages` explicitement veut son historique. Extraite en fonction pure (`pageCouvreLeConnu`) et testée sur les cas qui comptent : pas de repère, page vide, dates illisibles, égalité stricte, et la chaîne qui publie plus d'une page entre deux runs.

### J'avais posé une mine la veille

`SPOTIFY_PAR_RUN = 40` (hier) devait faire tourner la file d'images. Il l'aurait **gelée avant un seul tour complet**.

`image_checked_at` n'était écrit que dans la branche succès. Les trois sorties en amont — pas de lien, introuvable, nom qui ne matche pas — sautaient l'horodatage. Or le tri est `nullsFirst` : un groupe non horodaté **revient en tête** au run suivant et reprend un créneau.

Mesuré : 269 groupes, dont **95 sans aucune clé `spotify`**. La requête exacte du cron ramenait **40 lignes pour 24 groupes interrogeables**, et ce bloc de 95 ne pouvait jamais être franchi. La file se serait asséchée en une dizaine de runs, la majorité des groupes liés jamais revérifiés — le run restant `ok` avec `updated: 0`, sans qu'aucun check ne le signale.

Attrapé **avant son premier run planifié** : le cap a été déployé à 12:51 UTC, le dernier run datait de 04:15. Corrigé aux deux bouts — le SELECT ne prend que les groupes ayant un lien (fenêtre 24 → 40 interrogeables, vérifié en base), et tout groupe examiné est horodaté, y compris en échec non fatal. Seul le `break` fatal n'horodate rien : là, on n'a rien examiné.

### Le cron qui échoue le plus est celui que le monitor ne regarde pas

`recover-mvs` échoue à **304 secondes** — le `maxDuration` de 300 — les 21, 22 et 24/08, réussissant le 23. **3 sur 4.** Un run tué n'écrit aucune ligne dans `scrape_log`, donc l'échec est invisible côté données ; seuls les runs GitHub Actions le disent.

Et `MONITORED_SOURCES` ne couvre que **10 des 14 sources** de `scrape_log` : `recover_mvs`, `aired_shows` et `data_health` n'y sont pas. Le butoir de temps posé hier n'a pas encore connu un seul run planifié — à vérifier au prochain créneau 10:20 UTC.

### Une correction datée

`episodes_missing_stages` lisait tous les `music_show` passés sans pagination. 745 lignes, +57/semaine : le plafond dur PostgREST de 1 000 tombe vers le **2026-09-30**. Passé ce seuil le check sous-compte en silence, et dans le mauvais sens — les épisodes anciens sortent de la lecture, l'indicateur BAISSE pendant que la dette monte. C'est l'un des rares checks dont le chiffre bouge vraiment (17 → 23).

### Vérification incidente

Entre le run `aired-shows` de 12:12 et celui de 16:47, les passages « non confirmés » passent de **30 à 27** et **Oh My Girl disparaît des trois shows** : les alias hangul écrits quelques heures plus tôt ont pris effet dès le run suivant.

### Ce qu'il ne faut PAS faire (réfuté, mesuré)

- **Grouper les 14 déclenchements pour économiser des minutes GitHub Actions** : le repo est **public**, les minutes sont gratuites et illimitées. Gain nul.
- **Chasser les `.range()` sans `.order()`** dans `checks.ts` : le fait est vrai, le risque ne l'est pas. Zéro chevauchement mesuré sur 34 runs (écart minimal 1 448 s pour une fenêtre de pagination de 4,9 s), et `synchronize_seqscans` ne s'arme qu'au-delà de 56 MB quand `events` pèse 3,4 MB. Ordre reproductible, vérifié par signature md5 sur deux transactions.
- **Paginer le SELECT des sources de `scrape-youtube`** : correct sur le principe, mais le correctif est **unit-négatif** — restaurer la couverture à 1 000 sources porterait ce seul cron à ~3 890 units/jour. À 355 sources, rien ne tronque. À revoir si le roster double.
- **Passer le rafraîchissement de `subscriber_count` en hebdomadaire** : ne rapporte que 5 units/jour de plus que le lot quotidien, au prix d'une planification et d'une question de fraîcheur.

### Décisions

- **Le journal du run portait déjà la réponse.** Les trois causes du gaspillage YouTube étaient dans `scrape_log.details` depuis des semaines — personne n'avait fait la somme.
- **Un correctif non éprouvé n'est pas un correctif.** Deux des miens (cap Spotify, butoir `recover-mvs`) ont été déployés hier sans qu'aucun run planifié ne les ait exercés ; l'un des deux était faux.
- **Une file d'attente doit avancer même en échec.** Tout élément examiné se marque, sinon il squatte sa place à vie — et c'est le cas DURABLE (un mismatch de nom) qui bloque, pas l'incident passager.

## 2026-08-24 (nuit) — La sortie de Miyeon était déjà en base, elle n'avait nulle part où atterrir

**Commits** : `6673537`, `93996ac`, `ff1d149` → `ff50ca6` sur `main`.

### Le constat qui renverse la question

Rudy : « Miyeon en a sorti un récemment et il n'est pas recensé. » Vérifié en base : **il l'était**. « MIYEON Japan Digital Single – RUN AWAY (2026) » existait depuis le 09/08, rangé sur le groupe **i-dle**, `member_id NULL` — il s'affichait donc comme une sortie d'i-dle. Même symptôme sur 2 events de Yeonjun (rangés sur TXT) et sur « Idle Song » de Soyeon.

Le problème n'était pas la découverte. C'était l'**atterrissage** : sans fiche solo, une sortie de soliste n'a aucun endroit où se poser.

Sur i-dle, la prémisse de Rudy est vraie à 4/5 : Miyeon, Minnie, Soyeon et Yuqi sont solistes ; **Shuhua ne l'est pas** (aucune sortie solo, seulement un OST en duo avec Minnie).

### Une mine était amorcée, découverte en vérifiant autre chose

`link-canonical-members` prend la row la **plus ancienne** comme canonique. Pour un soliste, la row de groupe précède forcément la fiche solo : le script aurait donc posé `canonical_id` **sur la fiche solo elle-même**.

La cascade est complète : `getSoloArtists` et le trigger `compute_group_artist_slug` filtrent tous deux sur `canonical_id IS NULL` → `groups.artist_slug` s'efface → `/artists/tzuyu` redirige vers `/artists/twice-tzuyu` → la fiche, ses MV et sa page deviennent inatteignables.

`tzuyu` et `yuta` étaient tous deux amorcés (même birthday **et** même stage_name que leur row de groupe). Le dry-run par défaut est ce qui a sauvé la mise. Une fiche solo est désormais la **cible** quelle que soit son ancienneté ; un cluster à deux fiches solo est refusé plutôt qu'arbitré au hasard.

Au passage : la fiche `jisoo` portait `1994-02-11`. C'est la date d'un homonyme, ramenée par un repli dégénéré — `createFromPayload` appelle `fetchMemberBirthday(stage_name, payload.name)` avec les deux arguments **égaux** pour un soliste, si bien que le garde anti-homonyme rejette la page correctement désambiguïsée et retient la page nue, celle de l'homonyme le plus célèbre. Corrigée en `1995-01-03` ; c'est cette date fausse qui empêchait le lien d'être déductible.

### Le modèle : un soliste n'est pas un groupe à un membre

C'est une **personne déjà en base**. `promote-member-to-soloist` part donc du slug de sa row `members`, jamais d'un nom — ce qui neutralise l'homonymie à la source (« Soyeon » existe chez i-dle ET LABOUM, « Jaehyun » sur 4 rows). `real_name` et `birthday` sont **recopiés** de la row source, jamais redevinés : c'est aussi ce qui rend le lien canonical déductible ensuite.

Les events sont récupérés sur un match **mot entier** du titre, pas une sous-chaîne — une sortie attribuée à la mauvaise personne coûte bien plus cher qu'une sortie manquante.

`enrich-group-media` rend `enrichNewGroupMedia` appelable sur un artiste déjà en base : sans lui une fiche promue à la main restait vide jusqu'au cron du lundi, c'est-à-dire exactement la « fiche bâclée » que Rudy refuse.

### Les alias hangul : le préalable, pas un à-côté

**131 groupes sur 268 sans aucun alias hangul.** Les chaînes KBS / SBS / MBC titrent en coréen : sans alias, la vidéo qui _prouve_ le passage ne matche pas et le groupe passe pour « annoncé mais jamais diffusé ». 23 des 30 passages non confirmés visaient des groupes à `name_aliases = []`. Étiqueter avant de combler ce trou aurait marqué « non diffusé » des passages **réels**, à l'échelle du roster.

**93 récupérés** — 59 par fandom, 34 par MusicBrainz, les deux sources étant complémentaires et aucune suffisante.

### Vérification

- `/artists/miyeon` 200 : 2 MV (RUN AWAY + F.F.L.Y, la vidéo de coulisses écartée par la blacklist), 3 liens streaming, agence CUBE, vrai nom, date de naissance. 213 units YouTube.
- `/artists/{jisoo,tzuyu,yuta,yuqi}` 200 ; `/groups/{jisoo,tzuyu,yuta}` 307.
- `artist_slug` intact après les liens ; `twice` et `nct127` restent à NULL.
- Les 9 groupes qui produisaient les faux non-confirmés portent tous leur hangul.
- 996 tests verts, format et lint propres.

### Décisions

- **Une fiche solo prime sur l'ancienneté.** La convention « la plus ancienne est canonique » vaut pour deux memberships ; elle s'inverse dès qu'une des deux rows EST la fiche de la personne.
- **Recopier plutôt que redevenir.** Toute donnée d'identité déjà en base se recopie ; la redemander à une source externe rouvre l'homonymie qu'on venait de fermer.
- **Un échec réseau n'est pas une absence de donnée.** `.catch(() => null)` faisait passer un 503 MusicBrainz pour « pas trouvé » et avait fait rater Oh My Girl, dont le hangul existe pourtant.
- **Refuser plutôt que deviner** sur un alias ambigu : ces alias servent un matching en sous-chaîne, où un parasite contamine tout titre qui le contient.

### Reste à faire

**Les fantômes de lineup.** La prémisse « la bascule du 21/08 a supprimé l'annoncé » est fausse : l'annoncé n'a jamais cessé d'écrire. Le vrai défaut est l'inverse — des passages annoncés jamais diffusés s'affichent en prod comme réels. Prouvé sur M Countdown du 13/08 : 22 stages, dont **12 créés par la preuve vidéo le 21/08 (tous avec vidéo) et 10 par l'annonce le 07/08, dont 9 sans aucune vidéo**. `/groups/kissoflife` lie 4 fois vers ce passage qui n'a pas eu lieu. Le préalable (alias hangul) est maintenant levé ; reste le mécanisme d'étiquetage `lineup_state` + l'affichage.

## 2026-08-24 (soir) — Le quota n'était pas la contrainte, deux plafonds plus bas mordaient déjà

**Commits** : `3e98082`, `89bc19b` → `main`. CI verte. Commentaires de test purgés (9 lignes, dont 2 charges XSS publiques).

### La question posée

Rudy craint de saturer les quotas API si le roster grossit, et constate une inversion de priorité : des groupes inconnus en base pendant que TUIDE (HYBE) manque. Il pose aussi une règle ferme — **tout artiste qui passe dans une émission a sa fiche, complète**.

### Le quota YouTube n'est pas le problème, et le dire est utile

|                   |                                                                  |
| ----------------- | ---------------------------------------------------------------- |
| Coût récurrent    | **3,9 units par source et par jour** (352 sources → 1 370 units) |
| Un groupe         | 1,39 source × 3,9 = **5,4 units/jour**                           |
| Jours de routine  | 1 250 à 2 000 units sur 10 000 → **13-20 %**                     |
| Tripler le roster | ~4 300 units/jour, encore sous la moitié                         |

Le seul dépassement (11 889 units le 20/08) venait de **5 runs déclenchés à la main depuis `/admin/health`**, dont deux `channel-discovery` à 4 000 units — pas du régime permanent. Ces boutons n'ont ni cooldown ni garde-fou de budget.

### Mais deux plafonds bien plus bas étaient atteints, en silence

**`recover-mvs` échouait 3 runs planifiés sur 4.** Le cron enchaîne jusqu'à 120 groupes × plusieurs requêtes fandom séquentielles contre 300 s de `maxDuration`. Et **un run tué n'écrit aucun `scrape_log`** : l'échec était invisible côté base. Il a fallu compter les runs GitHub au créneau 10:20 UTC pour le voir — 3 `failure`, 1 `success`. C'est pourtant le cron qui remplit les catalogues vides.

Corrigé par un **butoir de temps** (230 s) plutôt qu'un nombre magique : il s'ajuste quand la latence bouge ou que le pool grossit, le run journalise ce qu'il a fait, le reste passe au lendemain.

**Spotify est le plafond le plus bas de toute la chaîne — et il ne rapportait rien.** 173 appels par jour pour **0 à 4 images** mises à jour, et deux coupures ce mois-ci dont une avec `Retry-After: 45 635` — **12 h 40 de blocage** le 21/08, 254 groupes sautés. Au passage : `spotify_followers` est NULL sur **268/268**, l'API ne l'expose plus en dev-mode. Migration 0073 (`image_checked_at` + index partiel) : 40 groupes par run, les moins récemment vérifiés d'abord. Roster couvert en ~5 jours pour un quart des appels.

### L'inversion de priorité est réelle, mais pas là où elle se voyait

TUIDE : ABD est une filiale de **Pledis, donc HYBE** — la maison mère était bien celle-là. Mais le groupe a **débuté le jour même** ; ce matin, il n'y avait rien à rater. Créé quand même, dossier complet.

La vraie inversion : **13 candidats à 5 000-85 000 fans Deezer dorment en `pending`** et ne sont pas au roster — Chanyeol (84 621), Suga (78 284), Cha Eun Woo (32 384), Taeyong (30 960), Ten, Jaehyun, Irene. Tous bloqués par la même chose : **`debutDate` est nul**. La porte exige une date concrète ET un signal d'audience ; un membre qui part en solo a une fiche fandom sans champ « debut », donc il ne passe jamais — pendant qu'un groupe inconnu avec une date propre et 5 001 fans passe. Le filtre n'est pas biaisé vers l'obscurité par choix : **il est biaisé contre les solistes**.

### « Fiche complète » : le vrai trou n'était pas le nombre de groupes

Les pages de shows maigres sont presque toutes Show Champion (7,3 artistes de moyenne contre 14,3 pour M Countdown) — et elles ont **100 % de couverture** (6/6, 7/7). MBC M ne poste que 6-7 vidéos ; depuis la bascule du 21/08 la vidéo fait autorité, donc un artiste annoncé mais non filmé n'a plus de fiche du tout. `docs/SCRAPING.md` le disait déjà : « un diffuseur ne poste pas toutes ses scènes ».

Le trou mesurable était ailleurs : **623 membres sur 1 290 sans date de naissance** (48 %, 137 groupes). Ce n'est pas un ornement — c'est la date qui produit l'event anniversaire. La moitié du moteur tournait à vide.

Cause : l'enrichissement passait par MusicBrainz seul, qui référence mal les groupes récents (TUIDE est reparti avec 7 membres et zéro date). **Fandom porte l'information et son API est gratuite** : 19/20 à l'essai. Deux gardes, parce qu'une date fausse crée un anniversaire fantôme que personne ne remarque — anti-homonyme (« Yuna » existe dans trois groupes) et anti-date impossible (un `Date` brut change le 31 février en 3 mars sans un mot). Branché à la création **et** en rattrapage.

**Résultat : 526 dates écrites sur 623.** Les 97 restants sont pour l'essentiel des groupes VIRTUELS (StelLive, MAVE:, PLAVE, PINKVERSE) — ils n'ont pas de date à trouver.

### Décisions

- **Mesurer avant de rassurer OU d'alarmer.** La crainte du quota ne tenait pas (14 % d'usage) ; mais en la vérifiant, deux plafonds réels sont apparus, dont un qui faisait déjà échouer 3 runs sur 4.
- **Un run tué ne journalise rien.** L'absence de ligne dans `scrape_log` est un signal, pas un silence. Compter les runs GitHub fait partie de la vérification.
- **Un butoir de temps vaut mieux qu'un plafond en unités** quand c'est le wall-clock qui contraint : il ne se périme pas.
- **Une seconde source vaut mieux qu'une source parfaite.** MusicBrainz est plus propre que fandom, mais il ignore le récent — et le récent est précisément ce qu'un calendrier doit couvrir.

### Reste à arbitrer

1. **La porte d'admission doit-elle accepter une forte audience SANS date de début ?** Ce seul changement fait entrer Suga, Chanyeol, Cha Eun Woo, Taeyong, Ten, Jaehyun.
2. **Un artiste annoncé mais non filmé garde-t-il sa fiche ?** La règle produit dit oui, mais cela réintroduit les fantômes que la bascule du 21/08 avait supprimés.
3. Les boutons remède de `/admin/health` n'ont ni cooldown ni budget — c'est ce qui a fait le pic du 20/08.

## 2026-08-24 (après-midi) — Le backlog vérifié, et une dette de design qui n'en était pas une

**Commits** : `ffda28c`, `506083a` → `main`. CI verte.

### Deux items sur sept n'existaient plus

Le BACKLOG listait trois items « vraiment ouverts, vérifiés » depuis le triage du 2026-07-20. **Deux étaient corrigés depuis le 2026-08-07** — le toggle « Birthdays » (commit `91bc483`, chaîne complète de la case cochée jusqu'au filtre du digest, test de non-régression inclus) et `name_aliases` dans le matching des titres MV (commit `09f2be7`). Ce n'est pas le code qui avait pris du retard, c'est le triage.

La preuve du second ne vient pas du code mais de la donnée : **19 MV n'existent en base que grâce au chemin alias** — leur titre YouTube ne porte que le nom hangul ou celui d'un soliste (TXT `연준` ×5, MONSTA X `기현` ×3, Mamamoo `마마무` ×2…), et tous ont été ingérés APRÈS le correctif.

### Une mine dormante

Ces mêmes 19 lignes sont exactement ce que `scripts/audit-mv-catalog.ts` aurait supprimé. Il appelle `matchesGroup` **sans les alias**, juste avant un `DELETE` réel avec FK en CASCADE. Le script n'est câblé à aucun cron : c'était une mine, pas un incendie — mais elle attendait la prochaine fois que quelqu'un lancerait un audit de catalogue.

### Un tri qui ne trie rien, un scraper qui ment

« Most followed » classait 267 groupes sur **79 follows posés par 3 comptes**, dont 195 à zéro : les trois quarts de la page étaient un A–Z déguisé en classement de popularité. Retiré jusqu'à ce que le signal existe.

`fetchSbsBoardLatestPost` : board HTTP 200 mais 0 post parsé → `console.warn` puis `return null`. Un `console.warn` ne sort nulle part, et le run se déclarait `ok` : **66 runs `ok` sur 69 depuis le 21/07 avec The Show silencieux**. La fonction lève maintenant, l'erreur part dans `scrape_log.details` et le run bascule en `partial`.

### Ma propre fonction de garde, prise en défaut le jour même

`isUsableAlias`, écrite le matin, ne testait que « contient au moins une lettre ». Deux fragments de wikitext étaient donc en base : `| katakana =` sur V8 et `에이엔 )}}` sur AEN — des chaînes qui servent de PRÉDICAT au matching des MV et des stages.

Le nettoyage des bords ne suffisait pas : il transformait `| katakana =` en `katakana`, un faux nom que plus rien n'aurait distingué d'un vrai. Un `=` ou un `|` marque une affectation de champ d'infobox et n'appartient jamais à un nom — le brut est donc **rejeté à la source**, pas nettoyé.

### La base autorisait ce que le code refuse

`profiles: update own` ne vérifie que la propriété de la ligne. Une policy RLS ne travaille pas colonne par colonne, et la clé anon est dans le bundle : un compte pouvait donc écrire directement en PATCH PostgREST.

Le composant Avatar sert l'URL **brute**, sans proxy, dès qu'elle contient `/storage/v1/object/`. Un `avatar_url` posé à `https://attaquant.example/storage/v1/object/pixel.png` satisfaisait ce test : le navigateur de chaque lecteur du fil allait chercher l'image chez l'attaquant, qui récoltait les IP. **Il suffisait d'un commentaire pour se faire une liste de visiteurs.**

Et l'exercice de la migration a attrapé une faille **dans ma propre contrainte** : la première version disait `like '%/storage/v1/object/…'`, dont le `%` de tête matchait aussi l'hôte de l'attaquant. Elle laissait passer très exactement ce qu'elle devait bloquer. C'est le deuxième trou de la journée que le fait d'exercer une migration révèle.

### La dette de palette avait trois causes, dont deux n'étaient pas la palette

Elle était classée « décision de design à prendre ». En la mesurant :

| Cause                                        | Nœuds | Ce que c'était vraiment                                                                        |
| -------------------------------------------- | ----- | ---------------------------------------------------------------------------------------------- |
| Le scan « clair » ne testait pas le clair    | tous  | `emulateMedia` ne peut rien contre `enableSystem={false}` — les deux runs scannaient le sombre |
| Deux modificateurs d'alpha                   | 9     | `text-faint/60` et `opacity-60`, qu'aucune retouche de palette n'aurait corrigés               |
| Un tag peint son fond avec sa PROPRE couleur | 4+    | chaque tag mangeait son propre contraste                                                       |

L'`opacity-60` des chips était le **seul** signal actif/inactif ET la cause de leur échec : il est passé sur la bordure, qui ne coûte rien en lisibilité. La teinte des tags descend de 12 % à 8 %. Et les trois jetons du thème clair sont assombris de 0,03 en luminance — même teinte, même chroma.

Les valeurs sont calculées, pas devinées : le modèle oklch→sRGB écrit pour l'occasion reproduit **exactement** les hex et les ratios mesurés par axe (`#007a5f`/3.98, `#926000`/4.05, `#616978`/4.18), ce qui rend la prédiction fiable avant de toucher au CSS.

Résultat : **0 nœud sérieux sur 5 pages × 2 thèmes**, et `DETTE_CALENDRIER` passe à la liste vide — le test ne tolère plus la classe `color-contrast`.

### Décisions

- **Un backlog se re-vérifie avant d'être suivi.** Deux items sur sept décrivaient un état vieux de trois semaines. Coder d'après la note plutôt que d'après le code, c'était refaire du travail fait.
- **Un garde-fou se prouve.** Deux fois aujourd'hui, l'exercice d'une migration a montré que le garde-fou lui-même était troué. Sans le bloc `do $$`, je livrais de la décoration.
- **« Décision de design » mérite d'être mesuré avant d'être accepté.** Sur trois causes, une seule relevait vraiment d'un arbitrage — et elle se réglait à 0,03 de luminance.
- **Un signal d'interface ne se porte pas par l'opacité.** C'était à la fois le seul indicateur et la cause de l'échec AA.

### Reste ouvert — arbitrage produit

- **`lineup_unmatched`** : 27 en attente, ~3 nouveaux noms distincts par jour. 7 visent une cible déjà au roster (bug de matching récupérable), 7 sont des doublons de graphie, 12 sont de vrais absents → élargir le roster ou pas.
- **`episodes_unconfirmed_lineup`** : 30 passages sur 8 épisodes, en hausse. 10 d'entre eux sont des slots solo structurellement inconfirmables tant que les solistes concernés n'ont pas de fiche.
- **Purge des 6 commentaires de test** (dont 2 charges XSS publiques) — suppression, elle revient à Rudy.

## 2026-08-24 — La zone commentaires, et un trigger que j'avais cassé la veille

**Commits** : `c0d7949`, `e01faf7` → `main`. CI verte.

### D'abord : j'avais cassé la prod

Le balayage de la zone commentaires a commencé par trouver ma propre régression. La migration `0067`, appliquée la veille, posait un trigger `comments_freeze_identity` référençant `new.mv_id` — colonne qui n'existe pas, elle s'appelle `event_id`.

PL/pgSQL est à liaison **tardive** : le corps d'une fonction n'est analysé qu'au premier appel. `create function` a accepté la faute, la migration a rendu `success`, et j'ai annoncé le correctif comme livré. Tout UPDATE sur `comments` échouait ensuite en `42703` — édition, soft-delete par l'auteur, et modération admin, puisqu'un trigger s'applique aussi au `service_role` (qui ne contourne que la RLS).

Reproduit en prod avant correctif, corrigé (`0069`), puis **exercé** sur cinq cas. L'exercice vit désormais dans la migration elle-même : un bloc `do $$` qui tente le cas passant et le cas refusé, puis annule tout. Une migration qui pose un trigger ne peut plus rendre « appliquée » sans l'avoir prouvé.

### Le fil Reddit, mesuré puis abandonné

Rudy voulait du thread imbriqué « si ce n'est pas trop galère ». Ce n'est pas la difficulté qui tranche, c'est la mesure : chaque niveau coûtait 28 px, soit **155 px de colonne de texte au plancher** sur un écran de 375 px — ~22 caractères par ligne, quand la bande de lecture confortable est de 45 à 75. Et le volume ne demandait rien : 6 commentaires en base pour 3 173 pages MV et 65 épisodes. L'implémentation était calibrée pour dompter l'abondance (repli automatique, une seule réponse visible, pagination en trois paliers) sur un produit qui cherche encore sa première conversation.

Pire : à `depth ≥ 1`, `replyPreview` valait **0**. Aucune réponse n'était affichée avant un clic, un clic par niveau. Sur l'unique vrai fil de la prod, 1 commentaire sur 4 n'était pas lisible au chargement.

**Fil plat à un niveau.** Une tête, puis toute sa descendance au même niveau, dans l'ordre où elle s'est écrite. Le contexte que portait l'indentation devient explicite — « ↳ @destinataire », en lien vers l'ancre du parent. C'est le modèle Substack/YouTube, et c'est un **retrait** de code : `MAX_INDENT_DEPTH`, `REPLY_LIMIT`, `REPLY_PREVIEW_ROOT`, la récursion du composant et les deux boutons « Show N replies » disparaissent.

Le `parent_id` reste écrit et intact : le rendu change, pas la donnée. Re-basculer vers de l'imbriqué le jour où un MV dépasse la centaine de commentaires ne demanderait aucune migration.

Mesuré après refonte, connecté, à 375 px : **287 px** de colonne pour une tête, **269 px** pour une réponse, **0 px** de débordement horizontal.

### Quatre trous en base

| Trou                                    | Ce qu'il permettait                                                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Policy INSERT de `comment_edit_history` | Poser un faux « historique d'édition » sur le commentaire d'un autre — public, et non retirable par la victime                  |
| `parent_id` non borné                   | Une chaîne de réponses assez longue faisait sauter la pile côté serveur : page morte pour tout le monde, irréversible par l'app |
| `comment_votes` en SELECT public        | Énumérer l'historique de vote complet de n'importe qui, clé anon en main                                                        |
| Corps d'un commentaire retiré           | Masqué au rendu, mais présent dans le payload — « supprimé » ne l'était pas                                                     |

L'archive d'édition n'est plus écrite par l'utilisateur mais par un trigger `security definer` : elle cesse d'être « best-effort applicatif » (un insert hors transaction dont l'échec était assumé dans le code) pour devenir un invariant. La profondeur est bornée par une colonne `depth` posée à l'insert, avec refus d'un parent appartenant à une autre cible. Le score passe par `comment_scores`, une fonction qui ne rend que l'agrégat.

Et `resolveReport` ne lisait pas l'erreur de son retrait : quand il échouait — ce que le trigger cassé faisait **systématiquement** — l'action rendait `ok`, le signalement passait en `resolved` et disparaissait de la file. Le commentaire restait en ligne, et l'unique `(comment_id, reporter_id)` empêchait de le re-signaler.

### Liens internes vers une redirection

`/groups/<slug>` répond **307** vers `/artists/<slug>` pour un soliste. Vingt sites construisaient l'URL à la main, donc pointaient sur la redirection ; sur la page d'un soliste, la ligne « Career » liait vers **elle-même**. Le slug d'artiste n'étant pas déductible de celui du groupe (9 des 38 solistes diffèrent), il a fallu le porter : colonne `groups.artist_slug` tenue par trigger, et un helper `groupHref` unique. Sweep de 13 pages × 20 solistes : **10 liens avant, 0 après**.

La colonne **retire** au passage deux résolutions ad-hoc qui refaisaient le travail à chaque frappe dans la recherche.

### Décisions

- **Le rendu peut être plat sans que la donnée le soit.** Garder `parent_id` coûte zéro et garde la porte ouverte.
- **Un contrôle qui ne change rien ne s'affiche pas.** Le tri Top/New n'apparaît qu'au-delà de deux fils ; la pill « top » de `/mvs` se retire quand rien n'atteint le seuil de note.
- **Une migration qui pose un trigger doit l'exercer.** Le succès d'une migration ne dit rien du trigger qu'elle pose.
- **Un test qui écrit en base écrit vraiment.** Mon exercice de vérification a soft-supprimé un vrai commentaire ; il a fallu le restaurer. Toujours envelopper dans une transaction annulée.

### Reste ouvert

- Les 6 commentaires en base sont des tests de Rudy, dont **deux charges XSS** — inoffensives (React échappe) mais publiques, et l'une est le seul contenu visible de `/mv/aespa-lemonade-mv`. Purge non faite : c'est une suppression, elle lui revient.
- Les commentaires d'épisode n'ont jamais tourné sur une donnée réelle (0 sur 65 épisodes) : le versant épisode de la file de modération n'affiche pas de lien cliquable vers la cible.

## 2026-08-23 (soir) — La chasse : 33 bugs qu'aucune page ne signalait

**Commits** : `f58765d`, `a2b9d4c`, `341bdda`, `844bb82` → `main`. CI verte.

Demande de Rudy : « fais un tour de l'app pour voir si tu arrives à en voir d'autres ». Neuf lentilles indépendantes lancées en parallèle, chaque finding passé à un réfuteur, puis **chaque survivant re-vérifié à la main** avant d'être corrigé — sur la base réelle ou sur la prod, jamais sur la parole d'un agent. 33 confirmés, 33 traités.

### Ce que la mesure a changé par rapport au rapport

Trois findings ont été **requalifiés** en les mesurant :

- « Le calendrier perd des events » était annoncé sans chiffre. Mesuré sur la prod : `America/Los_Angeles` voit **148 events en juillet et 146 en août** là où `Asia/Seoul` en voit 148 + 148. Deux events invisibles, sur aucune des deux pages.
- « Lineup TBA recouvre un lineup connu » était marqué _visible_ ; il ne l'est pas aujourd'hui. La marge mesurée est de **7 lignes** (47 events à venir, dont 30 shows, pour un plafond de 40). Latent, pas visible — corrigé quand même, mais dit comme tel.
- « Le matching des stages est trop laxiste » aurait pu coûter de la couverture. Titres des **667 stages déjà liés** relus par oembed : **666/666 passent déjà le strict**. Basculer ne perd rien. Sans cette mesure, le doute aurait bloqué le correctif.

### Les quatre familles

**Dates et fuseaux** — la plus grave. Le calendrier interrogeait un mois KST puis rangeait dans les jours civils du VIEWER : les bords du mois n'avaient de cellule nulle part. `isTimeTBA` décrivait une date pure depuis toujours sans que `eventDayKey` la traite comme telle (47 events). Le hero affichait une date KST à côté d'un D-day local. « This week » avançait de 24 h d'horloge, donc dupliquait ou sautait un jour au changement d'heure. L'âge d'un membre se calculait en années de 365,25 jours : **564 des 2 037 couples (membre, année)** tombaient un an trop bas le jour même de l'anniversaire.

**Vie privée** — le feed iCal servait un calendrier VIDE (donc effaçait celui de l'abonné) sur une simple lecture en échec, et le CDN gardait ce vide 1 h à 24 h. Le même cache faisait que « Reset URL » ne révoquait rien. Rien n'empêchait d'upvoter son propre commentaire — les 4 votes en base sont 4 auto-votes. La policy d'update des commentaires n'immobilisait aucune colonne. Le bucket `avatars` n'avait ni limite ni liste MIME, et son ménage ne supprimait jamais rien : **12 des 14 objets sont des orphelins publiquement servis**.

**Surfaces** — un soliste sortait trois fois de `/search` (deux cartes groupe vers une 307, une carte artiste). « Lea » ne trouvait pas « Léa ». Une note s'affichait dans `/search` sous le seuil que sa propre page applique — trois seuils pour une seule règle. Une réponse qu'on venait de poster restait cachée derrière « Show N replies ». La page épisode nommait le vainqueur « Idntt » quand le roster dit « idntt ».

**Écritures scrapers** — un épisode Inkigayo vivait à deux horaires (6 lignes à 15:25, le créneau officiel, toutes stage-linkées ; 10 lignes créées **après diffusion** à 12:20). La marque d'idempotence des push se posait après l'envoi sans qu'on lise son erreur. « (KR) » n'était pas un suffixe d'édition, donc le comeback était jeté. Le solo d'un membre allait au groupe parent même quand le soliste a sa fiche.

### Vérification

Serveur de prod local + curl sur quatre fuseaux : 296 events sur juillet+août partout, aucun perdu. `/search?q=taeyeon` passe de 2 cartes à 1 ; `q=lea` rend enfin Léa. `/show/the-show/2026-07-28` affiche « idntt » et non « Idntt ». Migration `0067` appliquée puis relue en base (limite 2 Mo, 3 MIME, trigger présent, policies de vote renommées). `repair-split-episodes.ts` a réaligné 16 lignes, re-vérification à 0. 962 tests verts, build prod OK, CI verte après chaque merge.

### Décisions

- **Un seuil, une règle.** `MIN_RATINGS_SHOWN` est désormais la seule autorité sur « montre-t-on une note ». Trois surfaces en avaient trois lectures.
- **Une donnée privée ne se met pas sur une étagère partagée.** Le feed iCal perd son cache CDN : révocable immédiatement, et le volume (1 feed) ne justifiait rien.
- **Une lecture en échec ne se déguise pas en résultat vide.** Le feed répond 503 plutôt que de rendre un calendrier valide et vide.
- **L'épisode fait autorité sur son heure**, pas le lineup qui passe. Une révision reste possible tant qu'il est à venir ; une fois diffusé, l'heure est de l'histoire.
- **Mesurer avant de basculer un matching.** 666/666 a transformé un correctif risqué en correctif gratuit.
- **Suppression laissée à Rudy.** `prune-orphan-avatars.ts` est écrit et sa revue tourne (12 orphelins, 1 155 Ko) ; le `--apply` n'a pas été lancé.

### Reste ouvert

- `eventHref` renvoie `/groups/[slug]` pour l'event d'un soliste, donc une 307 interne. Le corriger demande de faire voyager `is_solo` et le slug d'artiste dans toutes les requêtes d'events.
- Les 12 avatars orphelins, en attente du `--apply`.

## 2026-08-24 — « Pourquoi les anniversaires seulement pour les groupes suivis ? »

**Commit** : `851fa72` → `main`. CI verte.

### La restriction reposait sur un chiffre faux

Le commentaire justifiait le scope par « ~20 anniversaires/semaine sur tout le roster, ce serait du bruit ». Mesuré sur les 604 personnes datées : **11,4 par semaine en moyenne**, minimum 1, maximum 20 — le chiffre cité était le pire cas, pas la normale. Et le raisonnement se mordait la queue : le bloc n'est monté que sur la home CONNECTÉE et se masquait sans follow, donc il n'existait pour à peu près personne.

La réponse n'est ni « suivis » ni « général » mais un **repli** : les groupes suivis d'abord — le signal le plus fort quand il existe — le roster entier sinon, avec un titre qui dit lequel on regarde. Même patron que « Debut class of 2023 » qui s'élargit en « Debuted around 2013 ».

Au passage, la variante tout-roster n'envoie pas de `.in()` sur 250 UUID : **9 249 caractères d'URL**, mesurés, pour un filtre que la Map des groupes refait déjà côté TS.

### La famille de blocs qui manquait

Tous les rails regardaient DEVANT — Coming up, Just announced, Rookies, Upcoming. Rien ne regardait derrière.

| Bloc                          | Où                                | Matière                                |
| ----------------------------- | --------------------------------- | -------------------------------------- |
| `Music show wins · this week` | `/shows` (centre), rail `/groups` | 6/semaine, une par show                |
| `On this day`                 | rail `/mvs`                       | 9,7 clips/jour partagent le jour civil |

« On this day » est la seule mécanique du produit qui donne une raison de revenir **un jour où il ne sort rien**. Rendu réel : _Chewing Gum — NCT DREAM, 10 yrs · IDOL — BTS, 8 yrs_.

Écarté : les anniversaires de DEBUT (3 sur 7 jours) — retirés par décision produit documentée dans `generateAnniversaries`. Et pas d'anniversaires sur `/calendar` : la grille du mois en rend déjà 52 pour août.

### Deux bugs que le rendu du jour ne pouvait pas montrer

La revue adversariale (14 findings) en a sorti deux qui n'étaient visibles aucun des jours où j'ai vérifié :

- **`getOnThisDayMvs` affamait les années anciennes.** La sortie anticipée sur un compteur cumulé descendait de l'année récente et s'arrêtait à 12 lignes ; le tri final prétendait ensuite rendre les 4 **plus anciennes** d'un ensemble jamais interrogé en entier. Un 1er novembre, 2016 n'était jamais lu alors qu'il porte des clips — le bloc affichait « 9 yrs » avec du 10 ans à un `y--` de distance. Trois jours de l'année touchés, et ce nombre grossit à chaque scrape. Les 12 années partent maintenant **en parallèle** : le bug disparaît et 12 aller-retours séquentiels deviennent un round-trip. Vérifié — 1er nov : 9 → 10 ans ; 19 août : 7 → 12 ans.
- **`getRecentShowWins` comparait une date UTC à la colonne KST `kst_day`.** La fenêtre faisait 8 ou 9 jours civils KST, **jamais 7**. Conséquence : un show préempté (결방, fréquent) faisait remonter son vainqueur de la semaine PRÉCÉDENTE sous un titre affirmant « this week ». Et aucune borne haute, alors que la base porte déjà des épisodes à `kst_day` futur.

Plus : le 29 février débordait sur le 1er mars les années non bissextiles, l'erreur de chaque année était avalée, l'année de référence était lue en UTC quand le jour est ancré KST (« 0 yrs » neuf heures par an), le bloc affichait le nom scrapé (« Ateez ») au lieu de celui du roster (« ATEEZ »), et son titre restait un `<span>` au centre de `/shows`.

**Décision** : une justification chiffrée se re-mesure avant d'être suivie. Le « ~20 par semaine » a bloqué ce bloc pendant des mois pour une valeur qui était le maximum, pas la moyenne.

## 2026-08-23 (nuit, 2) — Les PR Dependabot, instruites avant d'être suivies

**Commits** : `efe5cd9` (15 bumps + artefact Playwright), `a5d453d` (upload-artifact v7, plugin-react) → `main`. **0 PR ouverte**, CI verte.

Trois PR traînaient, deux avec la CI rouge. Chacune a été instruite avant décision — 50 agents, 29 constats retenus sur 46.

### #110 (jest-dom 6 → 7) : le rouge n'était pas la dépendance, c'était NOTRE test

Diff des tarballs npm officiels : **33 matchers en v6, 49 en v7, zéro suppression, zéro renommage**. La map `exports` est identique, le paquet n'est pas passé ESM-only. Les deux seules ruptures : `@testing-library/dom` en peer obligatoire (10.4.1 déjà présent) et Node ≥ 22 (la CI est en 22). Le repo l'importe en **un** endroit, `vitest.setup.ts:1`, que Playwright ne charge jamais.

Sur le run rouge, le job `check` était **intégralement vert** — TypeScript, Vitest et build compris. Seul `e2e` échouait. Et la branche était basée sur `61fa624`, c'est-à-dire la version INITIALE de `tests/e2e/a11y.spec.ts` : celle qui scannait `/calendar` sans attendre la fin du streaming. Le commit suivant (`5704b28`) ajoute précisément `settle()`. **La PR est morte de notre propre flake**, treize jours durant.

Vérification indépendante avant de suivre : jest-dom 7 greffé sur main → 917 unitaires, 35 E2E, tsc, lint, build.

### #115 (16 paquets) : verte, et ma première alerte était fausse

J'avais cru voir un blocage — `@vitejs/plugin-react@6.1.0` tirant `@babel/core@8.0.0-rc.4`, une release candidate. Faux : le lockfile de la PR le résout en **7.29.7**. C'était mon `npm install` incrémental, depuis un arbre déjà modifié, qui fabriquait le conflit. Vérifié avec son propre lockfile : 914 unitaires, 35 E2E, tsc, lint, build.

15 des 16 bumps appliqués. `@vitejs/plugin-react` a résisté sur mon arbre et est arrivé le lendemain par #117, dont le lockfile, lui, se résout.

### #112 (`@types/node` 22 → 26) : écartée, et la règle posée

Sûr au sens étroit (TS 5.9.3 ≥ 5.6 requis, surface consommée inchangée, refactor `web-globals` déjà rétro-porté dans la ligne 22), mais **incohérent au sens utile** : typer contre Node 26 en exécutant Node 22, c'est demander à TypeScript de décrire des API que la machine ne sait pas exécuter, sur quatre majeures d'écart. DefinitelyTyped maintient justement une ligne `v22` vivante — six publications en quatre mois.

`dependabot.yml` ignore désormais les majeures de `@types/node`, avec la consigne de retirer la ligne le jour où la CI passera à Node 26. Dependabot a fermé la PR de lui-même.

### Le vrai correctif : de quoi diagnostiquer le prochain e2e rouge

`ci.yml` n'uploadait pas le rapport Playwright. Un e2e rouge était donc **indiagnosticable de l'extérieur** : l'API des logs répond `403 Must have admin rights`, et le mécanisme de commit comment n'existe que dans `db.yml`. C'est exactement ce qui a laissé #110 rouge sans que personne puisse nommer le test fautif — moi compris, qui en ai conclu à tort « échec sur le job e2e, cause inconnue ».

Le rapport part maintenant en artefact sur échec (7 jours). L'ajout a immédiatement déclenché #116 (`upload-artifact` v4 → v7), vérifiée puis suivie : v7 conserve les quatre entrées utilisées.

**Décision** : une PR de dépendance rouge s'instruit — quelle rupture réelle, où le repo touche le paquet, quel job échoue — avant d'être mergée OU refusée. Ici, deux des trois « échecs » ne venaient pas des dépendances.

## 2026-08-23 (nuit) — Observabilité, a11y outillée, agences complétées

**Commits** : `61fa624` (erreurs serveur + axe), `7ad0ece` (PWA + agences) → `main`. CI verte.

### Le mot de passe E2E n'était pas périmé — dotenv le coupait

Diagnostic dû à une question de Rudy. `E2E_AUTH_PASSWORD=9XhEpdvQ54#h` fait 12 caractères dans le fichier ; l'application en recevait **10** :

```
fichier : 57,88,104,69,112,100,118,81,53,52,35,104
process : 57,88,104,69,112,100,118,81,53,52
```

**dotenv traite `#` comme un début de commentaire inline, même sans espace devant.** Et le piège qui masquait tout : **la CI restait verte**, parce qu'un secret GitHub est injecté brut sans passer par dotenv. D'où ma conclusion erronée, répétée pendant des heures, de « credentials périmés en local ». Correctif : des guillemets. **27/27 en local**, golden path auth compris, pour la première fois de la session. Avertissement posé dans `.env.example` (versionné) et en mémoire.

### L'app ne voyait pas ses propres erreurs

Une exception dans un Server Component, une Server Action ou un route handler partait dans les logs Vercel — rétention courte, aucun check ne les lit. `src/instrumentation.ts` (`onRequestError`) les pose dans `error_log` (migration 0066) : best-effort et jamais throw, no-op sous `GITHUB_ACTIONS`, ni IP ni User-Agent, chemin tronqué à son pathname. Rétention 30 j dans le cron monitor, 30ᵉ check `server_errors_24h`. Vérifié de bout en bout avec une route jetable, ligne de test supprimée après.

### axe en CI, et ce qu'il a trouvé

`@axe-core/playwright` sur 6 gabarits + page groupe (slug découvert par clic) + les deux thèmes. **Premier run : 3 violations réelles** — `text-muted-foreground/70` sur du 10 px donne 4.20:1 en sombre et **3.12:1 en clair**, quand AA exige 4.5. Même à 85 % le clair reste sous le seuil : l'opacité était le mauvais levier.

Puis un second enseignement, plus intéressant : le test était à la fois **flaky et indulgent** parce qu'axe scannait des squelettes de streaming. Avec un `settle()` qui attend la fin du rendu, `/calendar` révèle **19 violations** sur les jetons de palette (`--faint` 2.47:1, `--teal` 3.90, `--amber` 3.58 en petit texte). C'est une décision de design, pas un correctif : le test verrouille donc que le contraste est le SEUL problème sérieux de cette page, dans les deux thèmes. Toute violation d'une autre nature échoue.

Et `/search` n'avait **aucun `h1`** — la destination du bouton central de la barre mobile.

### La couverture des agences était à l'envers

`agency` vient du scraper de debuts, qui ne visite que les nouveaux groupes : **97/106 rookies contre 5/41 vétérans**. Après backfill (matching strict, jamais d'écrasement, throttle 1 s) : **219/221 groupes actifs**, 40/40 vétérans, et `fandom_name` de 6 à 175. 31ᵉ check pour surveiller.

Le sondage des valeurs écrites — 2 mauvaises sur 221 — a mené à un défaut plus profond : dans `field()`, le `\s*` après le `=` est **gourmand et traverse le saut de ligne quand le champ est VIDE**. La capture démarrait sur le champ suivant, le lookahead de fin ne pouvait plus s'appliquer, et QQQ enregistrait « | current = · * KB · * Jisung · * Nine » comme agence. `[ \t]*` corrige — et le défaut valait pour TOUT champ vide de l'infobox : alias, membres, image compris.

### Invite d'installation PWA

`beforeinstallprompt` n'apparaissait pas une seule fois dans `src/` : hors iOS, l'installation n'était jamais proposée. Un composant unique remplace le hint iOS, les trois points de montage héritent du bouton.

**Décision** : un test qui passe sur une page en cours de streaming ne prouve rien. Attendre la fin du rendu avant de mesurer — c'est ce qui a transformé un test flaky et complaisant en test utile.

## 2026-08-23 (fin) — Les vainqueurs de music show, et le feed sorti de sa cachette

**Commits** : `5547f28` (vainqueurs), `4556431` (iCal + a11y) → `main`. CI verte.

### Le vainqueur transitait dans le parseur et finissait à la poubelle

`parseChartWinnersWikitext` ne gardait que `{episode, date}` — alors que la MÊME ligne de wikitext porte l'artiste, le titre et le rang, et que la page est déjà téléchargée pour la numérotation. Zéro source nouvelle, zéro requête en plus. Le « Nth win » est la monnaie du fandom (kprofiles en publie une page par mois) et n'existait nulle part chez nous.

Le parseur a été écrit **contre les 6 pages réelles**. Chaque piège ci-dessous a d'abord produit une sortie fausse — aucun n'aurait été trouvé sur une fixture inventée :

| Piège                           | Sortie fausse observée                                                          |
| ------------------------------- | ------------------------------------------------------------------------------- |
| `rowspan` sur artiste + chanson | « 6,045 » (les POINTS) vainqueur d'Inkigayo #1295                               |
| `colspan="3" {{N/a              | No show…}}`                                                                     | « No show, winner not announced » vainqueur sur 4 shows |
| `{{dagger}}{{Efn                | …}}`, dague en caractère, `style="background:#FFDEAD;` (guillemet jamais fermé) | « Good Goodbye" {{dagger}}… » puis « Pretty Girl" † »   |

Le bug de rowspan était un **problème de timing** : décrémenter les reports après placement faisait expirer un `rowspan="2"` dans la ligne même qui le déclarait. Le commentaire `<!-- 11th, 12th-->` distribue ensuite un rang par ligne couverte.

Deux décisions :

- **Résolution vers le roster par ÉGALITÉ seulement** (nom ou alias) — un vainqueur mal attribué serait affiché comme un fait sourcé. Les 10 non résolus sont tous légitimes : « Le Sserafim, Illit and Katseye » (collab), Taeyong, Yeonjun, I.O.I (hors roster). On garde le nom brut, sans lien.
- **Les vainqueurs sont lus même sur une page à numérotation incohérente.** Music Core 2026 écrit « 952 » deux fois — une coquille de la colonne épisode, qui ne dit rien de « I.O.I a gagné le 27/06 », ligne sourcée par deux références. Les deux faits sont indépendants et clés différemment. La règle sur les NUMÉROS ne bouge pas.

Affichage : bandeau sur la page épisode, ligne « Nth win — {show} » sur la page groupe. **Jamais un cumul maison** : notre base ne couvre que quelques mois, le rang vient de Wikipedia qui compte depuis les débuts. 61 vainqueurs écrits ; le cron `aired-shows` les rafraîchit.

### Le feed iCal était l'atout que personne n'a livré, et il était enterré

Un abonnement pour 3 comptes, et un seul point d'entrée : la 4ᵉ carte de `/account`. C'est pourtant la boucle de retour la plus robuste du produit — ni permission navigateur, ni PWA installée, contrairement au push iOS. Et le marché est vide : K-Event Calendar annonce la sync Google en « phase 2 » non livrée, kpopping n'a ni export ni abonnement, Blip est notif in-app et couvre 133 artistes contre nos 260.

Bloc sur `/calendar` (gaté connecté + ≥1 follow — le feed est scopé aux follows), **deux abonnements en un geste** (`webcal://` que macOS/iOS ouvrent directement, URL d'ajout Google) au lieu d'une URL à recopier, et `enableCalendarFeed` qui revalide enfin les deux surfaces. Modèle : Bandsintown, qui propose l'ICS juste après le choix des artistes.

L'**étape ③ de la landing** promettait « The Letterboxd of k-pop: score it, discuss it » — avec 2 notes et 6 commentaires en base. Remplacée par la capacité qui est réellement livrée.

### Douze titres de section étaient des `<span>`

Le correctif a11y §8.6 avait converti `PanelHeader` en `<h2>` mais laissé douze `label-data` écrits à la main sur les pages détail. Invisibles à la revue puisque le rendu est identique (Preflight neutralise taille et marge des headings), et aucune règle jsx-a11y ne les détecte — d'où un test de scan de source.

**Décision** : un parseur se valide contre la SOURCE RÉELLE avant d'exister en fixture. Les trois pièges de Wikipedia sont dans les tests parce qu'ils ont d'abord cassé en vrai.

## 2026-08-23 (suite) — Cinq lots enchaînés sur les findings de l'audit

**Commits** : `9562089` (push), `788e6da` (alias), `c1d217f` (shows), `44ef1ca` (pagination), `40e60ef` (SEO) → `main`. CI verte sur chacun.

### La boucle push pouvait mourir sans que rien ne le dise

`push_subscriptions` = 0 depuis le 21/08, donc `candidates: 0`, donc aucun envoi — et les crons rapportaient « ok ». La cause de la disparition n'est **pas** établie (le code d'envoi ne les a pas supprimées, aucun compte supprimé, aucune migration entre le 19 et le 22/08 ; le désabonnement depuis la cloche reste l'explication la plus plausible). Ce qui est corrigé, c'est l'invisibilité :

- l'interface lisait le **navigateur**, jamais la base — le bouton affichait « Disable » sur une table vide. `usePushState` réconcilie et tente **un** rattrapage (la server action est plafonnée à 20/24 h, une boucle brûlerait le quota) ; si le rattrapage échoue on affiche l'état réel plutôt que de mentir dans l'autre sens ;
- `public/sw.js` n'écoutait pas `pushsubscriptionchange` : toute rotation d'endpoint était perdue. Un service worker ne peut pas appeler une server action → route dédiée, authentifiée par le cookie de session, qui écrit le nouvel endpoint **avant** de supprimer l'ancien ;
- 29ᵉ check santé `push_loop_dead` : il croise « zéro abonné » avec « un envoi a pourtant réussi cette semaine », donc il ne crie pas tant que personne n'a jamais activé les notifs. Vérifié contre la prod : count 1 ;
- l'upsert `digest_log` avalait son erreur, alors que cette table porte l'**idempotence** du digest — une écriture ratée en silence fait ré-envoyer à tout le monde au run suivant. L'erreur passe le run en `partial`.

### La recherche ignorait 135 alias

« ZB1 » et « tomorrow x together » renvoyaient « No results » en prod. Aucun des trois chemins de recherche ne lisait `name_aliases`. Égalité ou containment uniquement, **jamais** le repli approximatif : plusieurs alias sont des romanisations bruitées (« Kiseu obeu raipeu Kisuoburaifu ») qui feraient matcher n'importe quoi.

Le vrai piège était ailleurs : le `normLite` du header réduisait `[^a-z0-9]`, donc « 방탄소년단 » y devenait la **chaîne vide** — une saisie en hangul ne pouvait rien matcher, alias ou pas. Il suit maintenant la règle de `normalize()` serveur, et le payload client porte les alias déjà normalisés.

### Les 64 pages épisode étaient des culs-de-sac

Aucun index, aucun voisin, et 658 passages qui ne pointaient que vers YouTube. Trois gestes : `StageCard` porte désormais **deux** destinations (la vignette → la scène du diffuseur, le pied → la page épisode ; deux liens frères, pas imbriqués), prev/next + « All episodes » dans le header d'un épisode, et une page `/shows` listant les 6 shows et leurs 64 épisodes. Entrée dans le footer — les 5 items de la barre sont arrêtés (Data Desk §6) — et dans le sitemap.

### `/mvs` servait 31 clips sur 2 920

Pagination par **curseur composite** `(start_at, id)` : 27 valeurs de `start_at` sont en doublon en base, un curseur sur la seule date sauterait des lignes. Vérifié sur 6 pages consécutives — 180 lignes, 0 doublon, 0 rupture d'ordre — puis au navigateur : 31 → 61 → 91 vignettes, toutes distinctes. Server action et pas `?page=` (R5 avait démonté les pills `<Link>` pour cette raison). Les notes voyagent avec la page, sinon tout clip chargé après le premier écran afficherait « Be the first to rate ».

### SEO : deux familles de pages sans visuel propre

Les 64 pages épisode servaient l'OG de la **home** ; les ~1 250 pages artiste déclaraient un bloc `openGraph` **sans `images`**, ce qui casse l'héritage de l'`opengraph-image` racine. Chacune a maintenant la sienne, en version texte. Plus un `BreadcrumbList` sur groupe / artiste / MV / épisode — le seul balisage envisagé que Google rende visiblement en SERP.

**Décision** : un état affiché à l'utilisateur se réconcilie avec la source de vérité, il ne se déduit pas d'un cache local (navigateur, liste plafonnée, seuil dupliqué). Les trois bugs de la journée sont la même erreur sous trois formes.

## 2026-08-23 — Audit produit, puis le lot « ville fantôme »

**Commit** : `ff9c6c6` → `main`. Audit produit en amont (58 agents : 4 lentilles internes, 3 de veille concurrentielle, un juge par recommandation) — 50 pistes, **34 retenues**, puis revue adversariale du diff (22 agents, **11 findings confirmés**, tous corrigés avant merge).

### Le défaut le plus visible n'était pas une feature manquante

Relevé sur `/groups/seventeen` : `1 follow · 0 Followers · — Avg score`. Sur les pages MV : `— / 10 · 0 ratings · Discussion — 0 · No comments yet`. La base porte **2 notes, 6 commentaires, 52 follows sur 3 comptes** — donc ~3 500 pages annonçaient à leur premier visiteur que personne n'est là.

La règle qui l'interdit était **déjà écrite** (`BACKLOG.md:7`, « un compteur à zéro est une anti-preuve sociale ») ; elle n'avait été appliquée qu'aux features gelées, jamais au livré. Ce lot la rejoue : cellules variables sur la strip de stats (avec une nouvelle cellule « Last drop », la seule peuplée pour tout le monde), panneau de notation masqué sous 3 votes (le slider reste), compteur de commentaires masqué à zéro, « N follows » retiré des 4 surfaces de `TrendingList`. Tout est réversible en une ligne le jour où il y a du monde.

### Trois surfaces ne portaient rien

`/search` sans requête rendait **une phrase grise** — alors que c'est le bouton central de la barre mobile. Trois blocs déjà vivants y sont posés en grille. L'onboarding n'offrait que les 222 groupes : un fan de Lisa ou G-Dragon n'avait **aucune** occasion de le suivre au seul moment prévu pour ça. Et 527 pages membre n'affichaient aucun clip (`mv_kind='member'` = 17 lignes en tout) — elles montrent le catalogue de leur groupe.

### Les filets

`global-error.tsx` n'existait pas : une exception dans le root layout échappait à `error.tsx`. Trois détails que la doc Next 16 embarquée tranche : les exports `metadata` n'y sont pas supportés (→ composant React `<title>`), il faut ses propres `<html>`/`<body>`, et **`retry` ≠ `reset`** — `reset` ne fait que vider l'état du boundary et rejoue le même arbre serveur cassé, `retry` rafraîchit d'abord.

`/u/[username]` était la seule page publique sans `metadata` : titre générique et **indexable**, alors que les features sociales sont gelées. Et « En pause »/« Inactif » étaient les deux seuls libellés français rendus aux visiteurs.

### Ce que la revue a rattrapé

Six défauts introduits par le diff lui-même, dont trois que je n'aurais pas vus :

- le **JSON-LD** servait encore `aggregateRating` avec 1 note pendant que la page ne l'affichait plus — or Google exige que le contenu balisé soit visible ;
- la **MvCard** promettait « ★ 8.5 · 1 » et ouvrait une page sans note : le seuil est passé en constante partagée, dans un module **client-safe** (le poser dans `community.ts` a cassé le build — il tire `next/headers`, et MvCard vit dans le graphe client via `CollapsibleMvs`) ;
- la grille de la strip **réservait une colonne aux liens même sans liens** : 7 groupes (`links = '{}'`) avaient un panneau à moitié vide. Mobile et `md:` doivent être indexés sur des nombres différents ;
- l'ordre des cellules sacrifiait « Avg score » à la troncature — c'est « Upcoming » qui saute, la section du même nom étant 300 px plus bas ;
- « Last drop » était en **KST** quand les vignettes MV de la même page sont dans le fuseau du viewer ;
- la page groupe paginait les **3 139 lignes** du catalogue en 4 allers-retours pour lire UN timestamp → `getLastReleaseForGroup`, une ligne.

**Vérifié en prod** : `suction` rend `md:grid-cols-1` pour un enfant, `aespa` `md:grid-cols-4` pour quatre, aucun `aggregateRating` sous 3 notes, « Mar 2026 Last drop » sur Seventeen (= la valeur SQL), `/search` vide qui rend ses 3 blocs.

### Diagnostic du push mort (lecture seule, aucun cron déclenché)

`push_subscriptions` = **0 ligne** : voilà pourquoi `candidates: 0` depuis le 21/08. Établi : le code d'envoi ne les a pas supprimées (`removed: 0` partout), aucun compte n'a été supprimé, aucune migration entre le 19 et le 22/08. Il existe un désabonnement utilisateur (cloche/toggle) qui supprime la ligne — l'explication la plus plausible. `digest_log` = 0 **reste inexpliqué** : l'upsert est bien formé (la contrainte unique existe), il a tourné avec `sent: 2` cinq jours de suite, et son erreur est avalée.

Le vrai livrable : trois défauts structurels rendent la panne **invisible** — `push-toggle.tsx` lit l'état du navigateur et jamais la base (il affiche « Disable » sur une table vide), `public/sw.js` n'écoute pas `pushsubscriptionchange`, et **aucun** des 28 checks de `/admin/health` ne regarde la plomberie de notification. C'est le lot suivant, pas celui-ci.

**Décision** : une surface publique n'affiche jamais un compteur à zéro ni une moyenne sous 3 votes, et un seuil d'affichage vit dans UNE constante partagée — sinon la vignette et la page qu'elle ouvre finissent par se contredire.

## 2026-08-22 (nuit, 3) — Audit : neuf lectures fausses en silence

**Commit** : `eeacf70` → `main`. Audit adversarial déclenché par le bug précédent — 5 lentilles indépendantes, un réfuteur par finding, 12 pistes, **9 confirmées en interrogeant la prod**, 3 réfutées (dont deux sur le code livré une heure plus tôt).

### Le plafond PostgREST est DUR

`db-max-rows = 1000`, et `.limit(2000)` ne le lève pas : mesuré, `?limit=2000` sur `members` répond `206` avec `Content-Range: 0-999/1268`. Le client Supabase ne signale rien. Quatre lectures mentaient donc sans lever la moindre erreur :

| Lecture                     | Tronquée                   | Conséquence                                                                                                                            |
| --------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| cron `scrape-music-shows`   | 1000 / 1218 membres actifs | la garde anti-homonyme ne voyait plus le second porteur d'un nom → 27 noms attribués au mauvais groupe, **écrits en base** chaque jour |
| `getGroupEventCounts`       | 1000 / 4165 events         | 102 des 260 groupes classés « sans contenu » par le tri de l'onboarding                                                                |
| anniversaires du calendrier | 1000 / 1268 membres        | 121 des 679 anniversaires absents                                                                                                      |
| `/admin/images`             | 1000 / 1268 membres        | « Sohyun » à « ZZONE » invisibles, donc incorrigeables                                                                                 |

Correctifs : helper `fetchAllRows` (+ test — _une page pleine ne prouve pas qu'il n'y a plus rien_), et pour les comptes, un RPC (`group_event_counts`, migration 0064) : Postgres agrège, on transporte 260 lignes au lieu de 4165.

### Filtres divergents — deux surfaces qui se contredisent au même instant

- **Anniversaires sans filtre `status`** : la page groupe rangeait quelqu'un en « Former & pre-debut » pendant que le calendrier annonçait son anniversaire. Le **digest push** avait le même défaut — le pire endroit pour annoncer l'anniversaire d'un membre parti. Lecteur partagé `fetchActiveMembersWithBirthday` sur les 5 surfaces (pages, digest, feed iCal).
- **Compteur « N upcoming »** : comptait une ligne `members` par row sans `dedupePersons` — un soliste comptait deux fois. Il dérive maintenant de la liste elle-même : la divergence n'est plus exprimable.
- **Page d'un artiste solo** : ne fusionnait pas les anniversaires alors que `/groups/[slug]` y redirige — « No upcoming events » pendant que le compteur en annonçait un.
- **Badge « En pause »** : `getLastReleasePairsCached` oubliait `isMainOrNonMv`, donc une version `other_version` invisible partout ailleurs faisait passer un groupe pour actif. Exactement **un** groupe change de palier (Candy Shop, active → paused), vérifié en SQL avant merge.
- **`/admin/debuts`** : « 100 en attente » (le plafond) pendant que le badge de la nav, sur le même écran, affichait 306 — 281 rows en file.

**Vérifié** : le calendrier rend 52 anniversaires en août = exactement les 52 membres actifs datés de la base, les 6 anciens exclus.

**Décision** : toute requête sur une table qui peut dépasser 1000 lignes passe par `fetchAllRows` ou par un RPC d'agrégat. Un compteur et sa liste sortent de la même fonction.

## 2026-08-22 (nuit, 2) — « 13 stages dans le rail, 11 sur la page »

**Commit** : `0efa740` → `main`.

Rudy compare le nouveau rail à la page du groupe et trouve deux chiffres qui ne disent pas la même chose. Deux défauts distincts, dans la même fonction `getGroupStages`.

### Le filtre `stage_url` cachait les passages les plus récents

`.not('stage_url','is',null)` : un passage dont le diffuseur n'a pas encore posté la scène n'existait pas pour la page. **69 des 713 passages** en base — et ce sont mécaniquement les plus récents, ceux qu'on vient voir juste après une diffusion. C'est exactement la plainte d'origine sur le scraping des music shows (« il faut attendre trop longtemps avant de voir apparaître sur leur pages respectives ») : la donnée était là, l'affichage la jetait.

La vignette gère désormais les deux états — vidéo publiée → lien externe vers la scène ; pas encore → lien **interne** vers la page épisode et mention « Video soon ». Vérifié avant d'écrire : les 69 passages sans vidéo ont tous une page épisode (`show_episodes` peuplé, 6 titres tous dans les descripteurs), donc aucun lien mort. Un show hors descripteur ET sans vidéo rendrait une carte muette plutôt qu'un `href="#"`.

### Les compteurs affichaient le plafond, pas le total

`Stages — {stages.length}` où `stages` sort d'un `.limit(12)`. Un groupe à 25 passages annonçait 12. Même bug une section plus haut : `Music videos ({mvs.length})` sur `.limit(48)` — **Seventeen et FT Island en ont 56, Jay Park 57**, tous trois affichaient 48.

`getGroupStages` et `getGroupMvs` renvoient maintenant `{ rows, total }`, le `total` étant le `count: 'exact'` de la **même** requête PostgREST (gratuit). Le changement de type force chaque appelant à choisir entre la liste et le total — on ne peut plus réintroduire le bug par distraction. Quand la grille tronque, elle le dit : « Showing the 24 most recent ».

**Vérifié en prod** : Kiss of Life 13 = 13, IDID 25 (grille 24 + mention), Seventeen 56 MVs, Jay Park 57 MVs + 3 passages « Video soon ».

**Décision** : un compteur affiché ne se dérive jamais d'une liste plafonnée. Si la liste est bornée, le total vient d'un `count`, et la troncature est écrite à l'écran.

## 2026-08-22 (nuit) — Des rails qui parlent enfin de nos données

**Commits** : `7bbdf9e` (titres de sorties) et `207bd85` (blocs de rail) → `main`.

### 1. Les sorties annoncées avant d'être titrées

kpopofficial annonce « NCT 127 7th Full Album (2026) », puis **renomme sa page** quand le label révèle le nom : `…/nct-127-comeback-2026/` répond 301 vers `…/nct-127-blingy/`. La ligne restait figée sur le descripteur de format.

Deux niveaux : `comeback-ingest` remplace désormais un titre-descripteur par le vrai titre quand la source se corrige (mois courant + suivant, à chaque run du cron), et `scripts/refresh-untitled-releases.ts` rattrape le passé en suivant la redirection et en lisant l'`og:title`. **6 sorties corrigées en prod** — NCT 127 → BLINGY, SF9 → TENACITY… Le `source_url` est mis à jour en même temps, sinon le prochain run repartirait de l'ancienne URL.

### 2. Trois blocs de rail nourris par la base, à la place de blocs morts

Demande de Rudy : des blocs « MV this week », « Releases this week », « Most followed groups / solos ». Mesuré avant d'écrire — et trois de ces quatre idées ne tiennent pas :

- **MV / Releases this week** redisent le centre : `WeekGlance` sur la home, la grille du mois sur `/calendar`, le mur de clips sur `/mvs`.
- **Most followed** repose sur **52 follows de 3 comptes** ; `/groups` expose déjà ce tri (`pop_desc`).
- Et `subscriber_count`, qui aurait pu remplacer les follows, porte le nombre du **label** pour ~94 groupes sur 247.

Les blocs livrés sont ceux dont la base a la matière — et les rails en avaient besoin : `event_ratings` compte **2 lignes**, `comments` **6**. « Recent discussions » (seuil 3) ne rendait donc **rien** sur les 6 surfaces où il était monté, « Top rated » rien non plus.

| Bloc                          | Surface                             | Matière                  |
| ----------------------------- | ----------------------------------- | ------------------------ |
| `On music shows · 30 days`    | `/mvs`, `/groups`                   | 241 passages, 66 groupes |
| `Debut class of YYYY`         | `/groups/[slug]`, `/artists/[slug]` | 217 groupes datés        |
| `Rookies · debuted this year` | `/calendar`                         | 41 debuts sur 12 mois    |

Deux pièges attrapés à la vérification, pas au code :

- **La fenêtre glissait à la seconde** : deux rendus à 15 min d'écart donnaient OURBIRTHDAY à 10 puis 9 passages — l'épisode d'il y a 30 jours sortait de la fenêtre en cours d'heure. Borne alignée sur le jour.
- **« Debuted around 2013 » ne montrait que du 2015** : la fenêtre ±2 ans triée par date prenait son bord le plus récent. Tri par écart à l'année de référence — BTS voit maintenant Red Velvet, Mamamoo, EXO, BtoB.

Lecture paginée sur les passages : au-delà de 1000 lignes PostgREST tronque **sans erreur** et le palmarès mentirait en silence.

**Décision** : un bloc de rail ne redit jamais le centre de sa page, et ne se monte pas sur une donnée que la base n'a pas. « Recent discussions » ne reste monté que sur la home — la seule surface où il pourra vivre le jour où les commentaires arrivent.

## 2026-08-22 (soir) — Performances de chargement : JS, polices, images

**Commits** : `92a2638` (Supabase Realtime), `705d89f` (polices + bannière), `e91e4cd` (srcset) → `main`.

Audit en cinq axes (polices, images, JS client, payload RSC, cache et navigation), chaque finding soumis à un réfuteur qui devait **reproduire la mesure**. Le TTFB n'était pas en cause (137-340 ms à chaud) : tout le poids est dans les octets envoyés.

### 1. Le client Supabase partait sur toutes les pages — le plus gros poste

Chaque page servait 17 chunks pour ~360 Ko brotli, **quasi identiques d'une route à l'autre** : presque tout vivait dans le bundle partagé. Le plus gros chunk du build (251 780 octets bruts) contenait supabase-js avec **Realtime, Phoenix et GoTrue**.

`comments-realtime.tsx` est le seul import client de `@/lib/supabase/browser`, et `DiscussionsBlock` le montait **inconditionnellement**, avant même son seuil d'affichage — le commentaire d'origine l'assumait : « monté MÊME sous le seuil (sinon le bloc ne peut jamais apparaître en live) ». Le prix réel : 251 Ko de JS et un websocket ouvert sur chaque page, pour un bloc qui ne s'affiche **nulle part** (6 commentaires sur 2 entités en base, seuil à 3).

Deux correctifs, et **le second est celui qui compte** : le composant ne s'arme qu'à partir d'une activité réelle, et l'import du client Supabase passe en **dynamique** dans l'effet. Rendre le rendu conditionnel ne suffisait pas — vérifié par mesure, le chunk restait dans le bundle : c'est l'**import** qui compte, pas le rendu.

| Route             | Avant     | Après   |
| ----------------- | --------- | ------- |
| `/`               | 1 153 883 | 903 031 |
| `/groups`         | 1 154 933 | 903 967 |
| `/calendar`       | 1 160 407 | 909 555 |
| `/mvs`            | 1 144 111 | 893 145 |
| `/artists/[slug]` | 1 147 611 | 896 645 |

Soit **−22 % de JS sur toutes les routes**, et plus aucune trace de phoenix/realtime dans les chunks servis.

### 2. La bannière hero — l'élément LCP de toutes les pages groupe et artiste

Le cron écrit l'URL de bannière YouTube en `=w2560` et elle partait **brute**. Mesure sur aespa : **1 220 921 octets** pour une boîte de 672 × 210 CSS. Les trois sources de la chaîne bannière passent désormais par Cloudinary à la taille réellement affichée (1344 × 420 = DPR 2) : **172 737 octets, −86 %**.

Le crop **manuel** de l'admin n'est que redimensionné — jamais `g_auto`, qui re-cadrerait son cadrage délibéré. La bannière YouTube, ultra-large (2560 × 423) pour une boîte en 3,2:1, garde `c_fill,g_auto` qui choisit la zone d'intérêt au lieu de rogner au centre. 218 groupes concernés, 1 crop manuel.

### 3. Les polices — 206 Ko préchargés par page

Détail méthodologique qui m'a d'abord induit en erreur : les polices sont préchargées par les **hints du flight RSC**, pas par des `<link rel=preload>` dans le HTML. Un grep du HTML n'en montre aucune ; c'est le relevé Resource Timing qui les révèle.

- **Geist Mono** (23 108 octets) était préchargée sur 100 % des pages publiques alors que ses deux seuls usages vivent dans `/admin` → `preload: false`.
- **Archivo** (90 096 octets, 44 % du budget) était servie avec l'axe de **graisse** en 100..900. C'est lui qui coûte : pinner l'axe de largeur ne change rien (mesuré : `wdth@78..82` + `wght@100..900` = 90 104 octets). Or `next/font/google` **refuse** `weight` dès que `axes` est présent. D'où le passage en `next/font/local` sur `Archivo:wdth,wght@62..125,700` = **37 612 octets**, axe de largeur intact — `font-stretch: 78 % / 82 %` continue de fonctionner. Fichier sous OFL, licence jointe, métriques de repli calculées (`adjustFontFallback`) pour ne pas réintroduire de CLS.

**206 048 → 130 456 octets (−36,7 %)** et une requête haute priorité en moins. Vérifié au navigateur : face `archivo` **loaded**, `font-stretch` calculé à 78 %, graisse 700 — rendu identique.

**Invariant à tenir** : `.label-data` / `.label-data-inline` ne doivent jamais demander une autre graisse que 700, l'axe `wght` n'existe plus dans le fichier vendorisé.

### 4. Le srcset — 212 des 231 `<img>` n'en avaient aucun

Les composants posent `unoptimized` parce que le pipeline passe déjà par Cloudinary. Conséquence : **une seule taille pour tous les écrans**. Sur `/groups`, une tuile de 176,5 px téléchargeait l'image de 600 px — 44 316 octets là où ~10 000 suffisent.

Un **loader `next/image` personnalisé** rend le srcset sans ajouter de transformation : il réécrit la largeur dans l'URL Cloudinary déjà construite, en conservant cadrage et ratio. `unoptimized` n'est retiré **que** de `GroupCard`.

Piège évité : les tailles candidates par défaut de Next commencent à 640 px côté appareil — pour une tuile de 176 px, le plus petit candidat aurait été **plus gros** que le 600 actuel. La grille descend donc à 360/480 et gagne 200/300 côté `imageSizes`.

Mesuré en mobile 375 px DPR 2 : le navigateur choisit **384 au lieu de 600**, et les images au-dessus de la ligne de flottaison passent de **354 528 à 170 742 octets (−52 %)**.

Portée vérifiée : 37 `<Image>` dans le repo, 33 gardent `unoptimized` et ne passent pas par le loader ; les 6 restants basculent de l'optimiseur Vercel vers Cloudinary — 0 image cassée sur `/`, `/mvs`, `/calendar`, `/groups/aespa`.

### Ce qui a été mesuré puis ÉCARTÉ

- **`loading.tsx` sur les routes de détail.** Le réfuteur a montré que le correctif régresserait le fix soft-404 — décision déjà prise et documentée (`JOURNAL` du 2026-07-10, commit `a22d376`), et vérifiée en prod : `/groups/zzz`, `/artists/zzz`, `/mv/zzz` répondent bien **404**. Un `loading.tsx` au-dessus d'un segment dynamique fige le statut à 200. Le gain annoncé (~730 ms) était par ailleurs surestimé d'un facteur 2 à 3 : le delta réel mesuré est de ~240 ms, contre un coût SEO certain.
- **`prefetch={false}` sur les tuiles de groupe.** Réel mais invisible : l'A/B mobile throttlé ne bouge ni le FCP ni le `load`. C'est une économie d'invocations Vercel (~224 sur un scroll intégral), pas une amélioration perçue. À garder pour un lot « coût », pas « perf ».

### Ce qui reste, mesuré et chiffré

- **`/calendar` sérialise le mois entier** : 133 008 octets de prop `events` pour 285 events, soit 46 % du document, alors que seuls les jours à venir sont rendus.
- **`/groups` sérialise 256 slugs et leurs UUID** dans le flight : 65,8 Ko, dont ~5,8 Ko d'UUID inutiles côté client.
- **Toutes les routes sont dynamiques** (`ƒ`), y compris `/about`, `/privacy`, `/terms` : le layout lit les cookies, ce qui opte tout l'arbre. Le vrai remède est PPR, parqué pour cause de soft-404.

**Vérification** : tsc, 866 tests, eslint, prettier, build prod, mesures avant/après sur serveur de production local et au navigateur pour chaque correctif.

## 2026-08-22 — Filtre MV, recherche tolérante aux fautes, contenu des pages

**Commits** : `ad19724` (filtre MV), `30b83ca` (recherche), `62b900c` (pages) → `main`.

### 1. Des dérivés publiés comme des clips

Rudy signale un « MV » Hi-Fi Un!corn qui est un épisode de coulisses : « [Beh!nd Un!corn] … #14 FANTASIA photo shooting & PHANTOM PAIN MV shooting ». **Deux failles indépendantes** :

- **La stylisation.** La blacklist raisonne en mots, et le « i » de Behind est un « ! ». La règle ne voyait rien. Les titres sont désormais re-testés sur une variante **dé-stylisée** (`! 1 0 3 4 $ @` → `i i o e a s a`), qui ne sert QU'à re-tester la blacklist : au pire on rejette un peu plus, on ne peut pas accepter un dérivé de plus.
- **« MV Shooting » vs « MV Shoot ».** Le suffixe `-ing` cassait la frontière de mot. La règle est **ancrée à M/V**, donc « Kep1er 'Shooting Star' M/V » et « DAY6 "Shoot Me" M/V » restent des clips.

**Audit complet** (« check si ce n'est pas arrivé ailleurs ») : les 3 047 MV visibles repassés au filtre. Familles trouvées, toutes relues avant écriture — M/V Monitoring Clip (TWICE, 9), MV Review (NewJeans, 6), MV EVENT/QUIZ (EXO, ASTRO, 4), projections 시사/상영회 (4), EXTRA & BONUS CUT (3), MV Demo, MV Interview, Synopsis, MV Set, MAKINGFILM, release Countdown, M/V COPY, MV Theory, documentaire ILLIT, concours aespa. **58 events masqués** (`hidden`, réversible).

**Une règle écartée** : « DIY M/V ». Les 6 « VERIVERY - 'X' DIY M/V (Produced by VERIVERY) » sont de vrais clips auto-produits — écarter un clip réel coûte plus cher que garder un bonus. **Une règle structurelle mesurée puis rejetée** (« le marqueur MV est suivi d'un mot », 80 lignes sur 3 047) : elle jetait les « Apink … Music Video Official », les versions Drama/Selfie et « BTS 'Life Goes On' Official MV : like an arrow ».

Le gate ne s'appliquant qu'à l'ingestion, tout durcissement futur laisserait un résidu invisible : nouveau check `mv_title_rejected` + `scripts/audit-mv-titles.ts --hide`.

### 2. Recherche : fautes de frappe et requêtes à deux mots

- « **babymonster** » ne proposait **aucun membre** : `searchMembers` ne filtrait que `stage_name` et `real_name`. Le `groups!inner(…)` de `MEMBER_SELECT` est une projection d'affichage, jamais un prédicat — le nom du groupe était structurellement hors de portée. La brique de résolution existait pourtant (`resolveGroupTokens`, utilisée par les MV et les events) ; elle n'était pas câblée sur les membres.
- « **asa babymonster** » ne renvoyait **rien** : la phrase entière partait dans un seul `ilike`. Chaque token est maintenant résolu — le token groupe ouvre le roster, les tokens restants filtrent dedans. **UNION** et non `else`, sinon un nom de membre qui est aussi sous-chaîne d'un nom de groupe perdrait son résultat actuel.
- **Tolérance aux fautes** (`lib/search/fuzzy.ts`) : distance de **Damerau**-Levenshtein bornée. La transposition compte pour UNE faute — c'est le point, Rudy demande « si ça échange quelques unes » et Levenshtein classique facture « aepsa » 2. Budget selon la longueur (0 sous 4 caractères, 1 jusqu'à 7, 2 au-delà), plus une comparaison sur le **début** de la cible pour la frappe partielle ET fautive. L'approximatif est toujours un repli : `matchRank` garde exact > préfixe > contenu > approximatif.

**Deux pièges rencontrés en route.** `fuzzyMatches` accepte d'abord le containment : l'appeler sans garde de longueur faisait de « asa » un nom de groupe (« hwasa » contient « asa ») et « asa babymonster » renvoyait les 7 membres. Et **PostgREST tronque sans `ORDER BY`** : limiter à 3 côté SQL faisait disparaître la correspondance EXACTE — « asa » rendait Asahi / Masato / Jo et jamais Asa. On rapatrie un vivier avant de classer.

**Vérifié en build prod local** : `asa babymonster` → Asa seule ; `babymonster` → les membres ; `karina aespa` → Karina ; `jimin bts` → Jimin ; `babymonstre`, `aepsa`, `blakpink` → le bon groupe ; `asa` → **Asa** en tête. Limite assumée : « karina blackpink » renvoie vide (ET strict) — c'est correct.

**Piste écartée** : charger toute la table `members` pour scorer côté TS. Elle dépasse le plafond de 1 000 lignes sans `.range()`, ajoute un second cache pleine table, et imposerait une liste unifiée là où `/search` a quatre segments.

### 3. Contenu des pages

- **La fiche d'un membre n'affichait aucune date**, sur une app de calendrier. `getUpcomingEvents` / `getGroupStages` n'étaient appelés que par la branche SOLO (~40 pages sur 1 250). Les deux blocs restants étaient quasi toujours vides : « Solo releases » (17 MV `mv_kind='member'` en tout) et « Career » (18 personnes). Ajout de « **Upcoming — {groupe}** » (rendu seulement s'il y a quelque chose) et « **Recent stages — {groupe}** ». Couverture mesurée : 99 groupes ont des passages contre 29 avec un event futur — c'est le second bloc qui remplit réellement les pages. Les intitulés portent le nom du GROUPE : ce sont ses dates, pas celles de la personne.
- **Rail gauche mort** : `/groups`, `/mvs` et `/calendar` montaient `SidebarLeft` dans leur propre `<aside>`, hors du gate d'authentification. Vérifié en prod avant correction — un visiteur déconnecté recevait « You don't follow any groups yet · 0 groups · 0 upcoming » sur les trois pages, et l'aside n'étant pas `hidden`, le bloc s'affichait aussi en **mobile**. `LeftRail` est exporté avec un `className` paramétrable ; le comportement des connectés est inchangé.

**Piste écartée** : un bloc de rail « même agence ». Seuls **38 groupes sur 256** ont un labelmate en base — le bloc serait vide sur 85 % des pages, soit exactement le remplissage sans valeur à éviter.

**Vérification** : tsc, 866 tests, eslint, prettier, build prod, contrôles SQL et curl avant/après sur chaque correction.

## 2026-08-21 (nuit) — refresh-images : sévérité honnête + photos de membre qui désignent la personne

**Branche/commits** : `fix/refresh-images-severity` (`b4e7134`, merge `77c87c8`) → `main`.

**Point de départ** : le job GitHub `monitor` était rouge tous les jours depuis le 16/08. Cause immédiate : un seul désaccord de nom Spotify (`stellive (StelLive) ≠ spotify:스텔라이브`) mettait `refresh-images` en `partial`, donc le monitor en alerte, donc HTTP 500. Le diagnostic (5 axes en parallèle, chaque finding soumis à un réfuteur — 11 confirmés, 4 écartés) a trouvé nettement pire derrière.

**La sévérité était inversée.** Le prédicat `degraded` ne regardait ni les échecs d'appel Spotify ni les pannes de la phase fandom :

- run du **20/08 à 23:08 : 166 appels Spotify sur 167 en échec** (quota) → loggué **`ok`**. Un run avec 166 succès et un nom coréen → loggué `partial` ;
- `photos.failures` compte par **membre** alors qu'une coupure fandom échoue par **lot de 5** : le seuil `failures > checked / 2` était mathématiquement inatteignable. Et un non-2xx autre que 403 sortait de la boucle **sans rien incrémenter** — les 100 membres du lot ressortaient avec `photo_checked_at` rafraîchi, run `ok`.

Un désaccord de nom est désormais un **ÉTAT** (check `spotify_link_mismatch`), pas une panne de run. Même leçon que le `partial` permanent de `scrape-youtube` : un statut qui crie au loup n'est plus lu.

**Le garde de nom ne pouvait pas fonctionner.** Son `norm()` local faisait `replace(/[^a-z0-9]/g, '')` : `norm('스텔라이브') === ''`, donc **tout artiste au nom purement coréen était structurellement impossible à matcher**. Il utilise maintenant le `normalize` Unicode-aware de `group-match` **et** lit `groups.name_aliases` — la base portait déjà l'alias `스텔라이브`, personne ne le lui demandait. Le `Record` codé en dur (TXT seul) est supprimé, la DB porte aussi cet alias.

Au passage, un test de non-régression a révélé que l'inclusion brute validait « WEi → “Weird Al” Yankovic » (`'wei'` est contenu dans `'weirdalyankovic'`) — **l'exemple même que ce garde est censé arrêter**. Ce qui avait réellement tué cette classe en R4-B, c'était la suppression de la recherche par nom, pas le garde. Désormais : mots entiers, ou inclusion à partir de 4 caractères.

**Quota Spotify.** `spotifyArtistById` renvoyait `null` pour 404, 401, 429 et 5xx confondus. Il renvoie maintenant une raison typée, et un échec **fatal** (429 `QUOTA_EXCEEDED`, 401/403) interrompt la boucle au lieu de brûler 167 appels pour rien. Vérifié en conditions réelles : abandon en **899 ms** avec `retry-after=46549 s`. Noté aussi : `GET /v1/artists?ids=` (batch) renvoie **403** en dev-mode — aucun regroupement possible, l'appel unitaire est le seul chemin.

**Les photos de membres désignaient le groupe.** `pageimage` est l'image PRINCIPALE d'une page fandom : quand la page perso n'a pas de portrait, c'est la photo de **groupe** qui remonte. Constat prod : **210 membres sur 1 248 partageaient 78 images** — les 7 SF9 le même concept photo, les 5 FANTASY BOYS le **logo de leur émission**. Le repli par recherche ne vérifiait que la catégorie (or la page du groupe est catégorisée sous le groupe), et un titre désambiguïsé `X (Groupe)` ne subissait **aucune** garde alors que `finalTitle` suit les redirections. Deux gardes posées :

1. la page retenue doit **désigner la personne** (mots entiers sur le titre : stage name, vrai nom, ou dernier mot — les romanisations divergent) ;
2. une image **déjà portée par quelqu'un d'autre** est refusée, sauf même personne (`canonical_id`, ou même nom de scène : DK figure dans Seventeen ET dans l'unit DK X Seungkwan).

**Régression corrigée — la mienne, de la veille** (`14f5cd7`) : `mq.is('photo_url', null)` **mutait** le builder PostgREST réutilisé 13 lignes plus bas (`is()` fait un `append` et retourne `this`). `--stale` exécutait donc `photo_source_key IS NULL AND photo_url IS NULL` — intersection vide depuis qu'aucun membre actif n'est sans photo : l'outil de rattrapage des photos d'ère était mort en silence.

**Vérifications en données réelles** (pas seulement des tests verts) : SF9 8/8 photos de groupe refusées ; Seventeen **13/13 portraits conservés** (aucun faux rejet) ; rotation de 60 membres à 28 % de miss, dans la bande habituelle ; abandon Spotify sur 429 mesuré. Un faux rejet résiduel observé (1/60) : Yeseo, présente en double sous « Kang, Ye-seo » — c'est la classe `member_sort_names` déjà suivie, et l'effet se limite à « photo inchangée ».

**Ce qui reste à décider** : les 210 membres qui portent déjà une photo de groupe. Le garde empêche d'en créer de nouvelles mais ne nettoie pas l'existant, et l'expérience menée sur Jaeyoon (SF9) montre que vider `photo_source_key` ne fait que résoudre vers **une autre** photo de groupe : ces membres n'ont pas de portrait sur fandom. Les débrancher les ferait retomber sur l'initiale colorée. Arbitrage produit — remonté par le check `members_sharing_photo`.

**Transparence** : c'est mon audit des 167 liens qui a épuisé le quota Spotify du jour (reset ~2026-08-22 04:14 UTC). Le cron tourne à 04:00 UTC : le run de demain matin peut encore être 429 — il abandonnera proprement en une requête au lieu d'en brûler 167, et le suivant repartira normalement.

## 2026-08-21 (soir) — Music shows : reconstruire les épisodes depuis les chaînes des diffuseurs

**Branche/commits** : `feat/aired-shows-reconciliation` (`d062064`, merge `876123e`) → `main`.

**Point de départ (retour Rudy)** : numérotation incohérente, épisodes irréguliers, et surtout « il manque des passages d'artistes » / « il faut attendre trop longtemps avant de les voir apparaître ».

**Diagnostic en données réelles.** Tout le pipeline partait d'un lineup **prévisionnel** (carrd fan, boards broadcaster) capté dans une fenêtre étroite, et rien ne repassait derrière. Trois conséquences mesurées sur 13 semaines :

- **20 épisodes jamais collectés** (The Show 4/13, Inkigayo 6/13) — une semaine ratée l'était définitivement ;
- **412 passages dont 78 % seulement avec vidéo** ; `stage_url` était cherché dans une fenêtre de publication `[H-12 h, H+4 j]`, donc une scène postée le 5ᵉ jour était rejetée **pour toujours** ;
- des passages **fantômes** : M Countdown EP.941 (13/08) portait 10 groupes en base alors que l'épisode était un spécial « MCD Summer Camp » — un seul des 10 y est réellement passé.

Et une incohérence de numérotation invisible jusque-là : `events.episode_number` et `show_episodes.episode_number` étaient renseignés **indépendamment**. Music Bank du 21/08 affichait « #1304 » sur 5 tuiles et rien sur 2 autres ; The Show du 14/07 portait **deux numéros différents pour le même épisode**.

**La bascule** : partir de la seule source qui ne ment pas — la vidéo postée par le diffuseur. Son titre porte la **date de diffusion** (`Mnet 260820 방송`, `@뮤직뱅크(Music Bank) 260821`, `| 쇼! 음악중심 | MBC260815`, `@SBS Inkigayo 260816`, `| Show Champion | EP.608 | 260819`, `[THE SHOW] 260811 방송`) et, chez Mnet et Show Champion, le **numéro d'épisode**. Mesuré sur les 6 chaînes : 83 à 98 % des vidéos de show portent une date exploitable.

- `broadcast-harvest.ts` — lecture date + numéro. Trois validations : le jour de la semaine doit être le créneau du show, la diffusion ne peut pas suivre la publication de plus de 2 jours ni la précéder de plus de 45. Un numéro n'est retenu que **corroboré par 2 vidéos**.
- `aired-lineups.ts` — crée l'épisode manquant, crée le passage absent du lineup, pose `stage_url` **sans aucune fenêtre de publication** (l'appartenance est prouvée par la date lue dans le titre), et **signale** les passages qu'aucune vidéo ne confirme sans jamais purger.
- `episode-authority.ts` — la correction Wikipedia devient automatique. Elle n'existait qu'en script manuel depuis le 18/07, donc en pratique elle ne tournait jamais.
- Le numéro d'épisode se **recopie** de `show_episodes` vers ses `events` : c'est une propriété de l'épisode, pas du passage.

**Garde-fous, tous posés après un faux positif observé en dry-run** (291 créations relues avant application) :

- **`mentionsArtist`** : matching par **mots entiers**, obligatoire dès qu'un match écrit en base. `matchesGroup` teste une sous-chaîne sur le titre sans séparateurs — « ㅣKPOP LIVE STREAM » contient « ive » et inventait un passage d'IVE. Idem « I've been in love » → i + ve recollés : un nom de 3 caractères ou moins doit désormais tomber sur un **mot entier**, sans recollage.
- **Pas d'index de noms de membres** ici (contrairement au cron lineups, dont l'entrée est un nom déjà isolé) : sur un titre libre, « fan » (membre de NouerA), « jin » (BTS), « kim » (VVUP) et « junmin » (xikers) fabriquaient 119 passages inexistants.
- **Une vidéo qui nomme deux artistes du roster ne prouve rien** : « hrtz.wav - Highlight » créait un passage du groupe Highlight (titre de chanson = nom de groupe).
- Longueur minimale **dépendante de l'écriture** : 2 syllabes hangul suffisent (« 연준 » = YEONJUN). Le seuil unique à 3 les jetait toutes — TXT restait invisible sur 7 épisodes où KBS/SBS titrent son slot solo en hangul.

**Latence.** Nouveau cron `aired-shows` **3×/jour** (12:00, 16:30, 21:00 UTC). Il n'interroge que l'API YouTube et l'API Wikipedia — aucun scraping de site tiers, la limite « 1-2 fois par jour » de `CLAUDE.md` ne s'y applique pas. `scrape-music-shows` reste à 2×/jour pour les lineups. Les scènes sortent 2 à 8 h après la diffusion : elles sont désormais captées le soir même.

**Health honnête.** L'ancien bloc « numérotation incohérente » mélangeait vraies contradictions et simples trous de collecte (9 lignes sur 11 dans la capture de Rudy). Séparé en trois checks, et surtout : **`episodes_missing` est arbitré par la numérotation, pas par le calendrier**. Un « pas d'épisode ce dimanche » ne prouve rien — Inkigayo #1317 (28/06) est suivi de #1318 (12/07), numéros consécutifs à 14 jours d'écart : le 05/07 n'a jamais existé. Sur 9 trous calendaires, **8 étaient des déprogrammations** (Coupe du monde juin-juillet) ; seul M Countdown #937 (16/07) manque réellement. Nouveaux checks `empty_episodes` et `episodes_unconfirmed_lineup` ; les 4 blocs music-show ont maintenant un remède 1-clic qui les résout vraiment.

**Décisions.**

- **The Show n'est plus hebdomadaire** (`ShowDescriptor.weekly = false`) : Wikipedia ne lui connaît que 4 épisodes en 2026 (#394 → #397, numéros consécutifs à deux semaines d'écart) et sa chaîne ne poste rien les mardis intermédiaires. Sans ce drapeau le contrôle de régularité lui inventait 8 épisodes manquants.
- **Aucune purge automatique des passages non confirmés.** Un diffuseur ne poste pas toutes ses scènes : le doute va à la revue humaine. La liste sert d'ailleurs de **détecteur d'alias manquants** autant que de fantômes.
- L'épisode fantôme The Show du 18/08 (0 passage, #397 déjà attribué au 11/08) supprimé après vérification qu'aucun commentaire n'y était rattaché.
- Music Core 2026 reste à 2 épisodes non numérotés : la page Wikipedia est **elle-même contradictoire** (#952 le 27/06 et le 04/07). Le validateur refuse d'appliquer une autorité incohérente — on ne devine pas.

**Les passages n'avaient aucune surface.** Vérification faite, la page d'un artiste ne montrait que l'**à venir** : IDID avait 24 passages, tous avec vidéo, et une page qui semblait vide — les 643 scènes liées n'étaient atteignables que par le calendrier, à la bonne date. Nouvelle section **« Stages »** sur `/groups/[slug]` et `/artists/[slug]` (branche solo) : grille de vignettes au même langage visuel que les MV, avatar du diffuseur, `Show #épisode`, date, lien externe vers la scène. Vérifié au rendu sur build prod local (12 cartes sur IDID).

**Mesure en prod** : passages 412 → **703** (+291), avec vidéo 78 % → **91,5 %** ; 288 scènes liées ; 8 épisodes créés ; 201 numéros d'events resynchronisés ; 7 numéros comblés et 3 corrigés par l'autorité (dont le doublon Inkigayo #1318 visible sur la capture) ; passages non confirmés 44 → 35.

**Vérification** : tsc, 814 tests, eslint, prettier, build prod, dry-run intégral relu avant application, contrôles SQL après coup.

## 2026-08-21 — Statut d'activité des artistes + retours Dayoung / photos / Performance Video

**Commits** : `1d4ab39` (faux membres MB, Performance/Special Video), `14f5cd7` (priorité photos), `106968a` (statut d'activité) → `main`.

**Les deux pages Dayoung** (`/artists/dayoung` et `/artists/dayoung-wjsn-chocome`) : la seconde n'était pas une personne mais **WJSN Chocome**, le sous-groupe, importé comme membre avec la date de FORMATION du groupe en guise d'anniversaire. Cause : la relation MusicBrainz « member of band » existe **dans les deux sens** — sur la page d'un groupe elle liste ses membres (`backward`/`Person`), sur celle d'une personne elle liste **ses groupes** (`forward`/`Group`). Ni le sens ni le type d'entité n'étaient filtrés. Corrigé aux deux niveaux + un solo ne reçoit jamais de roster MB. Classe purgée : `dayoung-wjsn-chocome`, `tzuyu-twice` (anniversaire = debut de TWICE), `yuta-nct`. Check `solo_extra_members`.

**« Performance Video » / « Special Video » sont des clips** (retour Rudy) : une partie des sorties k-pop n'a pas de MV — leur seul visuel officiel est un Performance/Special Video (OURBIRTHDAY « HUNGRY », KISS OF LIFE « Painting », « Don't mind me »). Les blacklister les faisait disparaître. Règle implémentée : un format secondaire est `main` si sa **chanson** n'a aucun clip principal connu, `performance` sinon — via une clé de chanson extraite des guillemets du titre, suffixes de déclinaison (Side A/B, Korean ver.) retirés. Leurs dérivés (« … Video Behind/Teaser », « Shoot Sketch ») restent rejetés. Mesure : OURBIRTHDAY +2, KISS OF LIFE +9, classification relue ligne à ligne.

**Photos « 0 résolues »** : le bouton ne mentait pas sur le run, il lançait une rotation qui ne contenait pas ces membres — la sélection triait par ancienneté de vérification, donc les sans-photo (venant d'échouer) restaient au fond d'une file de 100. Leurs pages fandom existaient pourtant. **Les membres sans photo passent désormais en premier** : 12 → **0** (BADVILLAIN 5/5, NOWZ 3/3, MAVE: 4/4, Dayoung 1/1 via un repli de parent).

**Statut d'activité** (question « trop de groupes ? ») : les chiffres nuancent — 200 des 256 groupes ont sorti quelque chose en 12 mois, et les « inactifs » incluent NewJeans, iKON, FTISLAND, PENTAGON. Le défaut n'était pas le nombre mais l'absence de hiérarchie. `activityStatus()` (actif < 12 mois · en pause 12-24 · inactif > 24) pilote un tri **« Activity » par défaut** sur /groups, un badge discret sur la tuile, et l'exclusion des dormants du check « catalogue maigre ». **Rien n'est supprimé ni masqué** : les tris explicites restent purs, la recherche et les pages sont intactes.

**Piège traversé** : mes propres scripts de patch Python écrivaient un caractère **backspace (0x08)** à la place de `` dans deux expressions régulières — elles ne matchaient plus rien, ce qui faisait échouer un test « sans raison ». Leçon : quand un code manifestement correct échoue, inspecter les OCTETS du fichier tôt. Le dépôt a été scanné, il n'en reste aucun.

**Vérification** : tsc, 787 tests (mode CI), build prod, rendu vérifié sur `next start`, contrôles SQL après coup (0 membre actif sans photo, 0 parasite solo, 0 sans slug).

## 2026-08-21 (nuit) — Les remèdes de /admin/health deviennent opérants + audit complet

**Branche/commits** : `fix/mv-recovery-fandom` (merge `a48c373`), `639b295` → `main`. Rapport détaillé : `docs/AUDIT_NUIT_2026-08-21.md`.

**Point de départ (retour Rudy)** : « quoi que je fasse, ça change rien » — photos membres, catalogues MV, tout reste en l'état après un clic. Diagnostic en données réelles : le reproche était fondé, avec **trois causes distinctes** dont aucune ne se règle en relançant un cron. ① Les MV vivent souvent sur la chaîne du LABEL, jamais scrapée (OURBIRTHDAY : 84 Shorts sur sa chaîne, son « SQUEEZY » est sur celle de JYP). ② La découverte passe par `search.list` à 100 units ; `discover-channels` a brûlé **3 884 units et fini en 429** le 20/08 — quota mort, bouton affichant quand même « Lancé ✓ ». ③ Les « membres sans photo » sont des **données pourries** (`the-wind` = 5 musiciens d'un groupe indie américain, 19 noms au format « Kim, Yeon-hee ») : aucune photo ne peut exister pour eux.

**Solution — pipeline `recover-mvs`** : les pages fandom de sorties citent le lien YouTube du MV quelle que soit la chaîne hébergeuse. ~2 units/groupe au lieu de ~205, branché sur le pipeline existant via les `uploads` injectés (tous les gates conservés). **Mesure : 123 MV récupérés sur 25 groupes pour 205 units** (WayV 0→20, chungha 5→20, ZICO 4→17, colde 4→16 — chungha et ZICO étaient les « restes coriaces » du 20/08). Cron quotidien + remède 1-clic ; `discover-channels` ramené 20→3.

**Title-match** : `normalize` en NFKD **avant** `toLowerCase` (les capitales mathématiques n'ont pas de minuscule) — « 𝗩𝟴 » et « ＡＥＳＰＡ » ne matchaient pas. Alias hangul/hanja/roman alimentés depuis l'infobox (MiiWAN : 0 MV malgré 33 vidéos, titrées 미완소년).

**Garde anti-homonyme** : 3 groupes affichaient le catalogue d'un artiste ÉTRANGER (GENUS ← death metal italien, Puzzle ← Shota Shimizu, TOZ ← groupe turc). Une chaîne n'est seedée que sur signal k-pop (hangul, ou chaîne = groupe/agence). 6 events + 3 sources purgés — **la source légitime de TOZ préservée** (l'audit proposait une purge globale destructrice).

**Données** : 40 idols sans slug (rosters entiers NCT 127/DREAM, Hearts2Hearts, izna, QWER, G-Dragon) → invisibles partout, backfillés ; doublons MusicBrainz fusionnés (EVNNE avait 9 rows pour 5 membres) ; « Yu »/« U » d'OURBIRTHDAY réglé ; `debut_date` corrigé (22/07 = pre-debut, vrai debut 19/08). Racine corrigée à l'ingestion (`samePersonName`, jamais de virgule dans un nom affiché).

**Plateforme** : sitemap dépaginé (**1 929 MV sur 2 929 étaient absents** — `.range(0,4999)` ne contourne pas le plafond serveur) ; **429** reconnu comme quota ; statut de run crédible (1 source cassée sur 326 mettait tout en `partial` en permanence → plus personne ne lisait le statut) ; check `debuted_without_mv` en warn (le « normal, en construction » était faux).

**Audit complet** (6 dimensions, agents parallèles + vérification adversariale) : 59 findings importants et 52 idées, priorisés dans `docs/AUDIT_NUIT_2026-08-21.md`. Deux corrections d'analyse notables : le TTFB n'est pas en cause (75-150 ms à chaud, les pics étaient des cold starts) et le finding « h1 dans un div hidden » est un faux positif (streaming Suspense normal).

**Vérification** : tsc, 768 tests (mode CI), build prod, passe de masse mesurée, relecture des 123 MV insérés (aucun faux positif), contrôles SQL (0 membre sans slug, 0 solo cassé, 0 alias parasite).

## 2026-08-21 — Admin debuts : solistes complets, agences propres, bulk create, MVs immédiats

**Branche/commit** : `fix/admin-debuts-solistes` (merge `2b67cc7`) → `main`. Retours Rudy (Yuqi/Yves), traités en classes.

**Solistes** : « members vide » ≠ soliste — la nature vient du **template fandom réel** (`{{Infobox person}}` = artiste, `{{Infobox musical artist}}` = groupe, vérifié sur le wikitext live ; rien à voir avec les noms devinés initialement). Un soliste reçoit le **patron Lisa complet** : membre `position='Soloist'` + canonical **inverse** (le membership de groupe pointe le Soloist, avec re-pointage anti-chaîne). Réparé en prod : **Yuqi** (career (G)I-DLE liée, 5 MVs via la chaîne i-dle), **Yves** (6 MVs via PAIX PER MIL — sa source était sa chaîne perso de vlogs), G-Dragon/Baek A Yeon/Jang Haneum dotés de leur Soloist, **12 groupes dé-flaggés** is_solo (TOZ, MAVE:, EL7Z UP… créés « solo » faute de lineup parsé).

**Agences** (« Paix Per Mil GOLDEN MOON BlockBerryCreative Hunus Entertainment ») : `parseAgency` — segments `<br>`, marqueurs `'''KR:'''`, périodes y compris préfixées « (Korea; 2018–2021) » (cas IZ*ONE reproduit en review) : seules les agences **« present »** restent, jointes par « · ». **19 agences réparées** en prod. 8 tests fixtures réelles.

**Admin** : bulk **Create** sur les deux files (cap 5 + garde-temps 200 s — 15 dossiers séquentiels dépassaient le plafond 300 s Vercel), rows décidées **retirées** de la liste (pending-only), **enrichissement média immédiat** en `after()` (scrape de la source sinon découverte+seed — fini la page vide jusqu'au cron) + `revalidateTag` groups/events (sans quoi le nouveau groupe restait invisible 1 h de cache).

**Anti-récurrence** : checks `solo_without_soloist_member`, `agency_wikitext_residue`, `groups_without_members` (info). **Review adversariale** : 4 défauts confirmés (timeout bulk, périodes préfixées, kind irrésolu silencieux, chaîne canonique) — tous corrigés avant merge.

**Vérification** : tsc, 756 tests, build prod, pages `/artists/yuqi` (career + MVs) et `/artists/yves` vérifiées en build local, redirects 307, SQL 0 solo cassé / 0 agence wikitext.

## 2026-08-20 — Lot 6 : rails latéraux contextuels par page (validé par Rudy)

**Branche/commit** : `feat/contextual-rails` (merge `27bb585`) → `main`. Proposition design validée par Rudy AVANT code (périmètre complet + les 4 nouveaux blocs).

**Quoi** : le rail droit était identique partout (Recent comebacks + discussions) — doublon auto-référentiel sur /mvs (l'exemple de Rudy), même bloc répété sur toutes les surfaces (NN/g « right-rail blindness »). Blocs recomposés par page (`components/rails/`), règle : **un bloc ne lie jamais vers la page où il est rendu**. Home = comebacks + **Top rated** (module notation enfin visible hors /mvs) + **Birthdays this week** (groupes suivis, fuseau viewer) + discussions · /mvs = **Coming up** (miroir futur du contenu central) · /calendar = **Just announced** (tri par date de DÉTECTION, dates fuseau viewer) · /groups = **New on KStage** · pages groupe/artiste (les 2 vues, la solo rejoint PageRails) = **In the spotlight** (artiste courant exclu) · /mv = catalogue inchangé, repli mono-MV = Spotlight seul.

**Review adversariale multi-agents avant merge** (8 agents, 4 dimensions → réfutation par finding) : 3 confirmés, tous corrigés — indentation vue solo (gate Prettier CI), dates KST vs fuseau viewer dans Just announced (incohérence rail/grille sur la même page), et **repli /mv auto-référentiel prouvé en prod** (ONE PACT « U SO HOT » : seul MV de son groupe ET top-10 comebacks pendant ~10 jours → la page se liait elle-même ; structurellement reproductible à chaque nouveau groupe découvert avant son backfill).

**Vérification** : tsc, 745 tests (mode CI), build prod, curl des 7 surfaces (labels contextuels présents, ancien bloc absent, 0 lien vers soi-même sur le repli kandis mono-MV).

## 2026-08-20 — Lot 5 : /admin/health actionnable (remède par check)

**Branche/commit** : `feat/admin-health-remedies` (merge `091c085`) → `main`.

**Quoi** : chaque check du data-health monitor porte désormais son **remède** — badge **AUTO** (un cron le résorbe, note qui), **1-CLIC** (bouton qui déclenche le cron réparateur maintenant : photos → refresh-images, catalogues maigres → discover-channels, sources muettes → scrape-youtube, épisodes non numérotés → scrape-music-shows) ou **REVUE** (note + lien direct admin debuts/events/images ou commande de backfill). Server action gardée admin, liste **fermée** de crons déclenchables (jamais notify/send-digest — leçon verify-automation-state), fetch Bearer CRON_SECRET vers l'**origin courant** (jamais la prod depuis un dev local) en `after()` — réponse immédiate, run jusqu'à 300 s, résultat dans scrape_log.

**Vérification** : tsc, 739 tests, build prod, gate admin 307 → /login. **Premier clic réel validé par Rudy le jour même** (run `refresh_images` 17:40 UTC : 100 photos vérifiées, 3 mises à jour, 0 échec) — et son retour a révélé le trou : scrape_log n'était **visible nulle part**. Complément (merge `022879f`) : section « Derniers runs de crons » en tête de /admin/health (10 derniers runs, statut coloré, durée, erreurs, details JSON dépliables) + libellé du bouton ajusté.

## 2026-08-20 — Lot 4 perf : payload RSC dégraissé, LCP priority, data cache public, sitemap épisodes

**Branche/commit** : `perf/lot4-payload-lcp-cache` (merge `5cffbb3`) → `main`.

**Quoi (mesures curl sur build prod locale)** : **/groups 550 → 234 Ko** de HTML (−57 %, ~5 083 → 1 828 tags, 215 → 63 img) — une seule liste slim par onglet (`GroupCardData` 5 champs), follows en ids + « Following »/« In the spotlight » dérivés côté client, trending par référence `groupId`, **fenêtre de rendu 48 tuiles** + IntersectionObserver (la recherche filtre toujours la liste complète). **LCP** : `priority` + `fetchPriority=high` explicite sur les 8 premières tuiles (next/image ne l'émet pas avec `unoptimized` — vérifié sur le HTML build) ; hero home/mvs, artist-hero et poster /mv étaient déjà priorisés. **/calendar 371 → 348 Ko** (−6 %, mesure honnête : le flight reste dominé par l'arbre rendu) — champs non consommés nullés à la source (`slimForCalendar`) + liste du filtre sérialisée UNE fois via le contexte. **Data cache partagé** : `getNonSoloGroupsCached`/`getSoloArtistsCached`/next-event/recent-releases tous-groupes (anon, revalidate 900-3600, tags `groups`/`events`) + `revalidateTag` en fin de `logScrapeRun` (point de passage commun des crons ; signature 2 args Next 16, try/catch pour les scripts hors runtime). **Sitemap** : pages épisode `/show/[show]/[day]` ajoutées (dédup show+jour KST, mapping `episodeHref`).

**Vérification** : tsc, 739 tests (mode CI), build prod, spec Playwright jetable verte (fenêtre+scroll, onglets, recherche, filtre calendrier, images priority), mesures avant/après au curl.

## 2026-08-20 — Retours Rudy sur Lots 1-3 : deux classes traitées en entier (webp corrompus, entités HTML)

**Branche/commit** : `fix/webp-integrity-html-entities` (merge `e4294d6`) → `main`.

**Contexte** : Rudy signale que les photos BABYMONSTER restent cassées et que les titres MV KATSEYE portent des `&quot;` — avec consigne explicite de traiter chaque erreur comme une CLASSE sur TOUS les artistes (« quasi perfection »).

**Classe A — webp corrompus (la vraie cause des images cassées)** : le Lot 2 avait validé les URLs (HTTP 200) mais pas le CONTENU. Scan exhaustif des 3 buckets (signature RIFF/WEBP sur 16 octets) → **180 objets corrompus** (155 member-photos, 25 group-photos, 0 banners) : octets U+FFFD (`EF BF BD`) dans le header RIFF = round-trip binaire→texte dans la couche upload du **runtime Vercel** (~24 juil.+ ; le même code en local produit des fichiers valides — aucun deploy dans la fenêtre → couche environnement, pas notre code). Servis 200 mais rejetés par navigateurs ET Cloudinary (« Invalid image file »). Réparation : 155 membres resettés puis re-résolus via le pipeline local (BABYMONSTER 7/7, re-scan final : **1688/1688 member-photos sains**) ; 10 group-photos référencées re-self-hostées depuis leur source fandom (`debut_candidates.payload`) ; 15 objets group-photos corrompus restants = **orphelins non servis** (purge en attente d'accord — `scripts/repair-group-photos-tmp.ts --purge-orphans`). Défense durable : **`uploadWebpVerified`** (upload + relecture `storage.download()` — pas le GET public, le CDN sert l'ancienne version après un upsert même-chemin — + validation signature, 1 retry, échec franc sans écriture DB) branché sur les 3 surfaces runtime (self-host, refresh, ingest debuts) ; le check `dead_image_urls` valide désormais le contenu des webp self-hostés (Range 16 octets), plus seulement le statut.

**Classe B — entités HTML (`&#39;`, `&quot;`)** : introduites par MA passe backfill du 19/08 — `search.list` renvoie des titres HTML-encodés (contrairement à `playlistItems`, décodé à la construction). Racine : `scrapeGroup` décode désormais les uploads injectés à la consommation (idempotent, source unique quel que soit le chemin d'entrée). Nettoyage DB : 35 titres décodés + 35 slugs régénérés via `buildEventSlug` (KATSEYE ×8, Taemin ×15, PLAVE ×4, Baek A Yeon ×3, MISAMO, EVNNE, ADYA, NCT DOJAEJUNG ×2). Vérifié : **0 résidu** sur titres, slugs, descriptions, noms de groupes et de membres.

**Vérification** : rituel complet (prettier, tsc, 739 tests vitest mode CI, build) ; scan intégrité re-run post-réparation ; requêtes SQL 0 pollution sur 5 surfaces. **Leçon** (répète l'audit Lot 2) : « URL vivante » ≠ « image valide » — toujours valider le contenu binaire, à l'upload ET au monitoring.

**2e passe (même jour, merge `9d5f83e`)** : Cloudinary rejetait encore 9b31e537 — header RIFF **intact** mais corps gonflé U+FFFD (46 310 o déclarés vs 83 391 servis) : le scan signature ratait cette classe. Nouvelle détection fiable : **riff_size + 8 = taille réelle** (±1). Re-scan → **64 objets de plus** (58 member-photos + 6 group-photos) : 58 membres resettés/re-résolus, libelante + x-in re-self-hostés ; orphelins à purger : 19. Défenses : `uploadWebpVerified` compare désormais l'objet relu **octet pour octet** au buffer envoyé (le test canonique) ; `dead_image_urls` valide la cohérence taille RIFF vs Content-Range (6 tests unitaires). Aussi : **bump `&r=` des URLs re-résolues** — Cloudinary cache par URL source, un objet réparé sous la même URL restait servi en erreur.

**Clôture (accord Rudy)** : les 19 objets orphelins corrompus purgés du bucket, scan final = **0 problème sur les 3 buckets** (1698 member-photos, 101 group-photos, 6 banners). Scripts tmp supprimés — l'incident est clos, les 3 défenses (verify upload, check contenu, canary logs) restent.

## 2026-08-20 — Audit peaufinage : Lots 1-3 livrés (notifs, images, moteur MVs)

**Contexte** : Rudy retient le partage tant que l'app n'est pas peaufinée (MVs manquants, images cassées, pages lentes, notifs doublées, ergonomie). Audit 4 axes en données réelles → `docs/AUDIT_PEAUFINAGE_2026-08-20.md` ; plan 6 lots validé. **CI verte sur les 3 merges.**

**Lot 1 — Notifs** (`24acabe`) : doublon structurel corrigé — un comeback J-1/J-0 partait 2× à 15 min (digest 10:30 + alerte 10:45, jusqu'à 4 push/comeback). Le digest exclut désormais les mv/release du jour local J/J+1 de chaque abonné (`coveredByComebackAlert`, source unique resolveKind, par fuseau) — l'alerte possède J-1/J-0, le digest le reste. Esthétique (MDN/web.dev) : icône par ARTISTE + grande image sur les comebacks, bouton « Open calendar » sur le digest, renotify piloté par payload (digest silencieux), timestamp = date de l'event. ⚠️ Vérif visuelle sur téléphone au prochain cron (ou dispatch manuel si Rudy veut voir tout de suite).

**Lot 2 — Images** (`281d39e`) : l'audit a infirmé « URLs mortes en DB » (189/189 = 200, 1297/1297 objets storage OK) — LA classe cassée = maxres YouTube construites au runtime (18/90 = 404) + repli client perdu en course d'hydratation. Fix : détection pré-hydratation par callback ref (complete+naturalWidth, MDN) dans HeroBackdrop ; **nouveau check `dead_image_urls`** (~75 HEAD échantillonnés/run monitor) ; allowlist +yt3.googleusercontent ; 2 URLs www.theaudiodb normalisées → r2.

**Lot 3 — Moteur MVs** (`da1bede` + passe one-shot) : 3 causes racines du compteur thin en hausse (109) — ① candidates[0] déjà en base = no-op sec (58 % des visites) → itération des candidats + deep re-scan fallback ; ② off-by-one cron/check (les 12 groupes à 5 MVs ne sortaient jamais) → aligné ; ③ débit 10→20/lundi APRÈS le fix. Check assaini : rookies < 90 j séparés (info). **Passe one-shot mesurée** : KATSEYE 0→8 MVs, Taemin 3→**19** (ère SMTOWN entière), MISAMO 0→3 (source JYP seedée), PLAVE 4→8, EVNNE 3→8, Baek A Yeon 1→5, ADYA 0→2, NCT DOJAEJUNG 0→2 (SMTOWN seedée) — ~40 MVs récupérés sur les cas emblématiques. Restes coriaces : ZICO/chungha/tribe (hits = Shorts/dérivés, gates corrects) → cron corrigé + revue.

**Restant du plan** : Lot 4 perf (LCP priority, /groups 550 Ko dégraissé, /calendar RSC, cache anonymes), Lot 5 admin/health actionnable (remède par check), Lot 6 ergonomie des rails (proposition design à valider avec Rudy — son exemple : « Recent Comebacks » auto-référentiel sur /mvs).

## 2026-08-20 — C-1/C-2 : clés legacy Supabase désactivées + compte E2E dédié

**Quoi** : Rudy a désactivé les **clés legacy JWT** (anon + service_role) dans le dashboard Supabase — fin du programme clés API commencé au C-0 (18/07). Vérifié immédiatement : clé legacy → **401** sur PostgREST, nouvelle `sb_publishable_` → 200, prod entière saine (home/groups/calendar/search 200, **feed iCal 200** = service_role `sb_secret_` au runtime Vercel), `.env.local` local déjà en nouvelles clés. Réversible resté inutile. Deadline Supabase (« fin 2026 ») réglée avec 4 mois d'avance.

**Compte E2E dédié** : `kstage.app@gmail.com` (username `Kstage`, confirmé, 10 follows) remplace le compte perso dans les secrets GitHub — découverte au passage : le golden path auth était **skippé en CI depuis le 17/07** (dernier sign-in de test), la CI verte masquait un spec non exécuté. **Preuve acquise le jour même** : job e2e success en 91 s sur `dd31ed1` + `last_sign_in_at` du compte pendant le run — le golden path tourne à nouveau réellement en CI.

## 2026-08-19 — Admin gérable (nav + KPI), préemptions 결방, deps soldées

**Branche/commit** : `feat/admin-nav-kpi` (merge `427844f`), `feat/show-preemptions` (merge `edfb7b1`, **migration 0063 appliquée via MCP avant merge**), `chore/deps-cropper-types` (merge `c0b1aca`) → `main`.

**① Admin gérable (demande Rudy)** : nav persistante dans le layout `/admin/*` — Hub · KPI · Health · Debuts · Suggestions · Feedback · Reports · Events · Images · Banners, avec **badges pending** sur les 4 files de revue (`/admin/health` et la nouvelle `/admin/kpi` n'avaient AUCUN accès hors URL tapée). Page **`/admin/kpi`** : croissance (comptes, +7 j/+30 j), engagement (users avec follow, push actifs/appareils, digests 7 j), usage (WAU/MAU via `product_events`), catalogue (groupes + % avec event futur, events futurs, MVs, artistes) — `getKpiStats` suit le pattern `getActivationStats`. Hub : cartes KPI + Health ajoutées.

**② Préemptions music-show (결방)** : suite du faux positif du 08/08 (« J-1 sans lineup: Inkigayo » alors que SBS avait déprogrammé les 2 et 9 août). `parseBoardPreemptions` (pur, 4 tests fixture réelle, wrap décembre→janvier), table `show_preemptions` (0063 : SELECT public, écriture service-role), `syncSbsPreemptions` (boards Inkigayo + The Show) branché best-effort au cron scrape-music-shows AVANT le check J-1 ; le check ignore un jour préempté ; `generateShowSlots({preempted})` → **plus de slot fantôme « Lineup TBA »** au calendrier/home (via `getUpcomingPreemptions` cache()). Vérifié de bout en bout contre le board réel (2 dates du post 768 parsées + upsertées, filtre futur OK). Couverture partielle assumée : seuls les boards SBS exposent ce format.

**③ Deps** : react-easy-crop 5→6.2.2 (breaking = packaging seulement ; la 6.0.1 corrige le sizing sous CSS resets — notre Preflight) + @types/node 20→**22** (aligné runtime CI, pas le 26 de la PR) + `npm audit fix` → 0 vulnérabilité. PRs #94/#92 soldées ; #95 (TS 7) reste à fermer côté Rudy. ⚠️ Vérif visuelle du crop avatar/banner au prochain usage (client, non couvert e2e).

**Vérification** : rituel complet par lot (prettier, tsc, vitest — 735 tests dont +5 préemptions, build, gate admin 307 vérifié en build prod) ; **CI verte sur les 3 merges + job db-repro vert** (1er run réel avec setup-cli v3 sur la migration 0063 — le « à surveiller » du bump de juillet est soldé).

## 2026-08-08 — kstage.app devient le domaine canonique + incident photos réparé (cap 1000)

**Branche/commit** : `432f6a2` (fix cap 1000), `61cdb0e` (BACKLOG), `5f97fb7` (bascule domaine) → `main`.

**Domaine** : Rudy a branché `kstage.app` (A record OVH → Vercel, HTTPS 200 vérifié). Bascule code : `SITE_URL` → `https://kstage.app` (metadataBase, sitemap 2193 URLs, robots, OG, emails, feed iCal affiché, JSON-LD groups qui était en dur), redirect **308** `kstage.vercel.app` → `kstage.app` **hors `/api`** — les crons GitHub (`PROD_URL`) et les feeds iCal déjà copiés par les users tapent vercel.app en direct, un redirect les casserait. **Matrice prod vérifiée** : kstage.app 200, vercel.app/groups → 308 kstage.app/groups, /api/search/groups 200 direct, robots/sitemap/og:url sur le nouveau domaine. **Chantier DNS clos le soir même** : le `www` a fini en A record `216.198.79.1` (plan B — le CNAME restait verrouillé par la redirection OVH) ; ⚠️ piège OVH traversé : supprimer la redirection a AUSSI retiré l'A de la racine (l'apex est retombé sur le parking OVH ~30 min) → A `@` recréé par Rudy, cert TLS ré-émis par Vercel. **Matrice finale 100 %** : apex/groups/calendar 200 (0,35 s), www → 308 → apex, vercel.app → 308, /api direct, sitemap 2193 URLs. Reste : Search Console (propriété domaine + TXT côté Rudy, puis soumission sitemap).

**Incident photos (signalé par Rudy — images cassées)** : la purge d'orphelins du 07/08 avait supprimé à tort **8 photos NCT DREAM/ZEROBASEONE**. Cause racine : `members` a franchi le **cap silencieux PostgREST de 1000 rows** (1162, dont 1142 photos bucket) depuis l'écriture du script en juillet (« ~850 rows, sous le cap » en commentaire) — les ~140 rows les plus récentes invisibles du croisement → objets classés orphelins → purgés. **Réparé** : photo_url reset + re-self-host fandom ciblé des 2 groupes (8/8, servies en 200 vérifié). **Classe corrigée (3 surfaces)** : script reprocess (croisement paginé), `checks.ts` (`fetchAllMembers` paginé — les checks tournaient sur 1000/1162), `getAllMembers` (picker Bias : ~108 artistes canoniques sur 1108 invisibles). Leçon ajoutée à la memory `supabase-query-gotchas` : re-vérifier les hypothèses de volume avant de rejouer un script daté ; quand une table franchit 1000 rows, auditer tous ses selects non paginés.

**Aussi** : alerte email « Scheduled scrapers failed » du 08/08 = le monitor faisant son travail — Inkigayo **déprogrammé** les 2 et 9 août (avis 결방 officiel sur le board SBS, vérifié à la source) → « J-1 sans lineup » ×2 → alerte voulue, s'éteint seule au cycle du 16/08. Item BACKLOG « préemptions 결방 » créé (faire taire le check + masquer le slot fantôme du calendrier) + **KPI dashboard admin** (demande Rudy, conseil d'un ami) ajouté au BACKLOG.

## 2026-08-07 — Reprise après 18 j d'autonomie : vague sécurité Next 16.3 + restes P1 du triage

**Branche/commit** : `chore/security-wave-2026-08` (merge `26470f3`) puis `09f2be7`, `4f359dd`, `d06ee7c`, `91bc483` → `main`. CI verte sur tout.

**État des lieux (18 j sans session, vérifié)** : le pipeline a tenu seul — 209 runs scrape ok / **0 erreur**, 395 events créés, 227 groupes, data-health cœur sain, prod up. MAIS : Next 16.2.10 exposé aux **9 CVE du July 2026 Security Release** (dont DoS High Server Actions), 4 vulns npm high, files humaines gonflées (326 debut candidates, 87 lineup unmatched), 5 profils / 0 nouveau / 2 push (Phase 4 jamais lancée), `kstage.app` acheté (OVH) jamais branché, clés legacy Supabase toujours actives (C-1/C-2 non faits ; coupure Supabase « fin 2026 », désactivation réversible).

**Quoi** : ① **Vague sécurité** : Next 16.2.10 → **16.3.0** (couvre les 9 CVE + gains passifs : Turbopack FS cache par défaut, SSR streams natifs), React 19.2.8, supabase-js 2.112.2 + ssr 0.12.4 (fixes PKCE), lucide 1.28, playwright 1.62 (binaires réinstallés), prettier 3.9.6, `npm audit fix` → **0 vulnérabilité** (PRs #105/#103 mergées, transitives réglées) ; `@vitejs/plugin-react` tenu à 6.0.2 (peer Babel 8-rc vs react-compiler), eslint-config-next aligné 16.3.0. ② **`name_aliases` → matching des titres MV** (`youtube.ts` + `channel-discovery.ts` + les 2 appelants sélectionnent la colonne) — un MV « NOWADAYS(나우어데이즈) » s'attribue enfin à NOWZ ; test hangul 선미→Sunmi. ③ **Warn diagnostique** quand le board SBS parse à vide (taille + échantillon markdown). ④ **`oversized_photos` scindé servis/orphelins** : les 23 objets lourds étaient TOUS orphelins (seed initial remplacé par le pipeline Spotify by-ID — vérifié `image_url` → i.scdn.co) → check croisé avec photo_url/image_url (`oversized_photos` = servis, warn ; `oversized_orphans` = info), script `--purge-orphans` (dry-run par défaut), purge appliquée : 23 objets ~38 Mo, buckets à 0. ⑤ **Anniversaires dans le digest** : la route les génère (generateAnniversaries pur, service-role, fenêtre 2 j/7 j, jours civils KST) et les fusionne aux events — le toggle « Birthdays & anniversaries » filtre enfin réellement ; `group_id` ajouté aux pseudo-events (conformité `UpcomingEvent`).

**Veille (sources officielles, 2026-08-07)** : TS 7.0 GA mais SANS API JS stable → Next ne le détecte pas avant 16.3+flag expérimental, typescript-eslint « not planned » avant 7.1 → **PR #95 rouge structurellement, à fermer, re-évaluer à TS 7.1** ; Vitest 4.1.10/Playwright 1.62 = routine ; clés legacy Supabase : deadline « fin 2026 », pas de date ferme.

**Vérification** : rituel complet à chaque étape (prettier, tsc, vitest — 729 tests dont +2 toggle anniversary, build 44/44, e2e 27/28, npm audit 0) ; CI GitHub verte sur les 3 pushes (golden path auth inclus sur 16.3.0) ; buckets re-scannés à 0 après purge.

**Décisions (Rudy)** : anniversaires = injecter au digest (pas griser) ; files admin = bulk-triage + auto-écart heuristique (à livrer) ; domaine = brancher `kstage.app` maintenant (config Vercel+OVH côté Rudy, bascule code après vérification).

**P2 livré dans la foulée** (`9e9fc88`, CI verte) : **bulk-triage des files de revue** — `sweepStaleReviewQueues` (pending ≥ 30 j → écarté, sans risque : les crons re-captent tout groupe qui perce), branché au cron quotidien `scrape-comebacks` (best-effort) ET au bouton admin « Auto-écarter ≥30 j » ; sélection multiple + Dismiss/Ignore selected sur les 2 listes de `/admin/debuts` (actions bulk `.in()` cap 200).

**Restes** : P3 bascule domaine `kstage.app` (gated : config Vercel+OVH côté Rudy, guide fourni — je bascule SITE_URL/redirect/sitemap après le ✓) ; PR #95 TS 7 à fermer (2 clics `@dependabot close`) ; #94 react-easy-crop 6 + #92 @types/node à traiter (prochaine session : cropper à tester manuellement, types→22) ; C-1/C-2 clés legacy (ensemble, réversible) ; E2E compte dédié + Search Console + recrutement bêta Phase 4 (Rudy).

## 2026-07-20 — Nettoyage : dépendances, code mort, scripts one-shot, triage BACKLOG

**Branche/commit** : direct `main` (`866824b`, `2919122`, `31008f2` + 5 merges Dependabot `c0d10c0`→`60b58b6`).

**Quoi** : ① **8 PRs Dependabot soldées** — 3 GitHub Actions (checkout/setup-node 5→7, setup-cli 1→3, conflit `db.yml` résolu), lint-staged 16→17, et le **groupe minor-and-patch (19 bumps)** : Next 16.2.10, React 19.2.7, sharp 0.35.3, prettier 3.9.5, playwright 1.61… `@vitejs/plugin-react` tenu à 6.0.2 (6.0.3 exige `@babel/core` 8-rc, conflit peer). Le rougissement CI de la PR groupée = prettier 3.9 reformatait 5 fichiers → reformatés (le fix attendu du bump). ② **Code mort retiré** (balayage multi-agents `knip` + contre-vérif grep, puis re-lecture directe — les verify-agents avaient sauté sur la limite de session) : `countUserComments`, `deleteRating`+`UUID_RE`, `SCORE_STEP`, `COMEBACK_SEND_UTC`, `revalidatePath('/')` doublé. ③ **Feature suggestion communautaire démantelée** : l'UI publique (dialog Suggest/Fix) avait été retirée au profit du widget Feedback → `submitSuggestion`/`submitArtistSuggestion`/`getTargetableEvents` + validateurs devenus test-only (`validation.ts`, `artist-validation.ts` + tests) supprimés (**décision Rudy**). Modération admin + tables + rate-limit RPC **conservés**. ④ **25 scripts one-shot** exécutés+périmés supprimés (backfill mai 2026, seeds roster kprofiles/dbkpop, `seed-roster` destructif, purges) — git garde l'historique ; **conservés** : runbooks documentés (`audit-*`, `backfill-mv-search`/`-reclassify-mvs`/`-episode-numbers`), remèdes-si-refire (`link-canonical-members`, `reprocess-oversized-photos`), triggers manuels, `add-named-groups` (42→17 scripts). ⑤ **Artefacts locaux** purgés (KStage.zip, Refonte design moderne.zip, tmp/, .agents/, scripts/roster/out/*.json, .superpowers/sdd/) + `.gitignore` nettoyé. ⑥ **INTEGRATION.md** archivé (`docs/archive/`), audit stratégique 2026-07-15 sorti de `output/` vers `docs/archive/`. ⑦ **Triage BACKLOG** : 4 items « à faire » en fait **déjà livrés** clôturés (nav calendrier client, rails `/mv`, admin hub, revalidatePath doublé) ; vrais restes vérifiés mis en avant : toggle « Birthdays » mort, `name_aliases` non branché au matching des **titres** de MV, warning SBS silencieux. `docs/README.md` rafraîchi.

**Vérification** : typecheck + **727 vitest** (−31 = 2 tests de validation supprimés) + build 44/44 + prettier verts après chaque étape ; imports orphelins tous nettoyés ; aucun import entrant vers les 25 scripts (grep). CI GitHub à confirmer après push.

**Restes ouverts (vérifiés, non-triviaux)** : brancher `name_aliases` sur `matchesGroup` dans `youtube.ts`+`channel-discovery.ts` (les MVs hangul/aliasés ne s'attribuent pas) ; toggle notif « Birthdays » (injecter les anniversaires au digest ou griser) ; `fetchSbsBoardLatestPost` null silencieux (log warning).

## 2026-07-19 — Lot J React Compiler : programme « Normes modernes » clos

**Branche/commit** : `perf/react-compiler` (merge `6b64939`) → `main`.

**Quoi** : `reactCompiler: true` (stable v16) + `babel-plugin-react-compiler` (devDep) — mémoisation automatique des composants client, remplace les `useMemo`/`useCallback` manuels au fil de l'eau. Le pré-filtre SWC de Next ne passe le plugin Babel que sur les fichiers JSX/hooks → coût de build localisé.

**Vérification** : build 8,7 s (référence 8,6 s — impact nul), 758 vitest (mode CI), e2e prod 27 passed / 1 skipped (identique à la référence) ; le golden path auth (surfaces optimistes follow/like) est couvert par la CI GitHub post-merge. Arbitre INP : Speed Insights à J+7.

**Bilan du programme (10 lots, 2026-07-18 → 19)** : A (LCP/quick wins), B (typedRoutes), C-0 (clés API, trempage → C-1/C-2 ≥ 20/07), D (supply chain + gate admin), E (fonts), F (rails/shell Suspense), G (5 routes détail streamées anti-soft-404), H (proxy.ts), J (React Compiler) **livrés** ; I (cacheComponents) **no-go documenté** (entrée ci-dessous).

## 2026-07-19 — Lot I `cacheComponents` : NO-GO documenté (l'invariant soft-404 prime)

**Branche/commit** : `feat/cache-components` (`b209d59`, **parquée non mergée** — l'essai complet y est committé). `main` intact.

**Quoi (l'essai)** : flip `cacheComponents: true` + conversions `unstable_cache` → `'use cache'` + `cacheLife('hours')`/`cacheTag` (getGroupsCached, getAllMembers, searchGroupList, allGroupsForClient, allGroupRefs) + footer caché (`new Date()` interdit dans un shell prerendu) + exemptions `unstable_instant = false` sur 15 routes bloquantes (5 détail = invariant 404, privées/auth, browse tissées viewer). **Build vert 49/49**, routes détail en Partial Prerender, pages statiques (about/login/signup/terms/privacy) avec vrais shells.

**NO-GO (matrice curl, build prod local)** : slug bidon → **200** + UI not-found streamée + `noindex` sur les 5 routes détail — le soft-404 canonique proscrit par l'audit 2026-07-10 ; et le redirect canonique (`blackpink-lisa`) → 200 client-side au lieu de 307. Mécanisme (source Next lue : `dynamic-rendering.js`, `create-component-tree.js`, `instant-config.js`) : le shell fallback PPR (layout + chrome) est servi AVANT le check d'existence → le statut HTTP est committé ; `unstable_instant = false` n'exempte que la **validation de build**, pas le serving du shell ; `dynamic = 'force-dynamic'` postpone le segment sans supprimer le shell. Le critère d'ABORT du plan (« si le flip force un boundary au-dessus du check d'existence → revert, l'invariant prime ») s'applique → abandon propre.

**Conditions de reprise** : (a) décision produit d'accepter le 404 streamé (200 + noindex) sur les pages détail, OU (b) un mécanisme Next de statut-avant-shell par route (fallback shell désactivable), OU (c) espace de slugs fermé (`generateStaticParams` + `dynamicParams=false` — incompatible avec des groupes ajoutés en continu). La branche parquée rebuild verte telle quelle si retenté.

**Décisions** : programme « Normes modernes » : Lots A→H livrés, Lot I = no-go assumé (pas un échec du plan : le gate a joué son rôle), Lot J (React Compiler) reste optionnel et indépendant du flip.

## 2026-07-19 — Programme « Normes modernes » : Lot G clos (routes 4-5/5 : artists + profil)

**Branche/commit** : `perf/streaming-artists-profile` (merge `7692571`) → `main`.

**Quoi** : patron anti-soft-404 appliqué aux 2 dernières routes détail. ① `getMemberBySlug` wrappé `cache()` (partagé generateMetadata/page — parité avec `getGroupBySlug`/`getEventBySlug`). ② `/artists/[slug]` : les DEUX branches streamées — solo : hero + agency/liens + fiche immédiats depuis la row, follow (viewer) en slot `fallback=null`, corps (events, MVs, carrière) en `SoloBody` sous Suspense ; membre : header + fiche immédiats, corps (solo releases, carrière, groupmates) en `MemberBody` sous Suspense. Seuls awaits bloquants = existence + résolution du redirect canonique. ③ `/u/[username]` : header identité immédiat depuis la row profile ; avatar owner (uploadable) en slot à fallback = Avatar statique 64 px (zéro shift), actions owner (Admin, PushBell, réglages) en slot `fallback=null` re-vérifiant le viewer côté serveur, corps (stats, pickers, notes, liked MVs, followed groups) en `ProfileBody` sous Suspense.

**Vérification** : tsc + prettier + vitest 758 (mode CI) + build ; matrice curl en build prod : bogus → **404**, `taemin` (solo) → 200 events/MVs streamés, `babymonster-ahyeon` (membre) → 200 groupmates streamés dans le HTML final, `blackpink-lisa` → 307 `/artists/lisa`, `/u/bogus` → 404, `/u/RemilioTest` → 200 Liked MVs ; e2e CI=1 : 27 passed / 1 skipped ; review adversariale multi-agents (3 lentilles → réfutation 2 votes/finding) : **0 finding confirmé** (l'unique soulevé — skeleton pouvant s'effondrer sur un corps membre vide — réfuté : dernier élément du layout, aucun contenu décalé). CI GitHub du merge : verte (vérifiée via l'API).

**Restes du programme** : Lot I (flip `cacheComponents` — prérequis structurels tous en place), Lot J optionnel (React Compiler), C-1/C-2 clés après trempage (≥ 20/07).

## 2026-07-18 (nuit) — Programme « Normes modernes » : Lot F + Lot G (3 routes/5)

**Branche/commit** : `perf/streaming-rails-shell` (merge `3995706`) + `perf/streaming-detail-pages` (merge `b76925e`, un commit par route) → `main`.

**Quoi** : ① **Lot F** : `PageRails` auto-suspendu (gate viewer interne pour SidebarLeft, SidebarRight sous Suspense, `RailSkeleton` à espace réservé) — le fan-out des sidebars ne bloque plus le premier octet ; sidebars des 4 pages listes idem ; **layout racine SYNCHRONE** (cluster user extrait en `HeaderViewer` async sous Suspense, fallback dimensionné) — le shell ne dépend plus d'aucune donnée, forme requise par cacheComponents. ② **Lot G routes 1-3** — patron anti-soft-404 : le SEUL await bloquant = check d'existence (mémoïsé, partagé avec generateMetadata), `notFound()` AVANT tout streaming, corps sous `<Suspense>` : `/mv/[slug]` (shell player immédiat ; catalogue = `getRailData` cache() partagé rail/mobile), `/groups/[slug]` (hero immédiat à slots streamés — ComebackTag, HeroMeta upgradée, GroupFollow ; `getGroupPageData` cache() ; `ArtistHero.meta` élargi à ReactNode), `/show/[show]/[day]` (`getEpisodeLineup` cache() partagé header/corps).

**Vérification** : matrice curl par route (slug bidon → **404**, réel → 200, contenu streamé présent dans le HTML, redirect solo 307 intact) ; 27/28 e2e verts en build prod (golden path auth inclus) ; rituel CI-mode. CI GitHub des 2 merges : **vertes** (confirmées via l'API le 19/07).

**Restes du Lot G** : `/artists/[slug]` (2 branches) et `/u/[username]` ; ensuite Lot I (flip `cacheComponents` — prérequis structurels tous en place), Lot J optionnel, C-1/C-2 clés après trempage (≥ 20/07).

## 2026-07-18 (soir) — Programme « Normes modernes » : tranche 1/2 (Lots A, B, D, E, H sur 10)

**Branche/commit** : 5 merges → `main` : `perf/lcp-images-waves` (`f7adf45`), `chore/typed-routes` (`c14fae8`), `sec/supply-chain-admin-docs` (`6006636`), `chore/middleware-to-proxy` (`4290cdb`), `perf/fonts-cls` (`66307f8`). Plan complet (10 lots A→J, basé docs officielles `node_modules/next/dist/docs` + doc Supabase) dans le plan-file — la tranche 2 (F rails/shell Suspense, G streaming pages détail, I flip `cacheComponents`, C clés API après action Rudy, J React Compiler optionnel) suit.

**Quoi** : ① **Lot A quick wins mesurés** : le poster YouTube de la page MV (élément LCP !) chargeait en `loading="lazy"` → `fetchpriority="high"` ; `priority` sur la bannière ArtistHero ; `images.qualities [70,75]` (le `quality={70}` du hero était silencieusement forcé à 75 par le défaut v16) ; vagues série réduites (/mv 5→3, /artists membre 4→2) ; `getGroupFollowCounts()` mémoïsé (le RPC tournait 2×/render sur home et /groups, 6 call sites) ; comments-realtime ne refresh plus les onglets cachés. ② **Lot B** : `typedRoutes: true` (stable v16) — props partagées typées `Route`, casts aux constructions dynamiques ; un href interne cassé = erreur tsc. ③ **Lot D** : Dependabot (npm hebdo groupé + github-actions) + step CI `npm audit` report-only ; **gate admin central** `src/app/admin/layout.tsx` (`requireAdminPage()`, les 9 pages passent au helper, gardes conservées = défense en profondeur) ; `SECURITY_AUDIT.md` rafraîchi (4 items « ouverts » corrigés depuis juin). ④ **Lot H** : `middleware.ts` → `proxy.ts` (dépréciation v16 soldée, runtime Node = prérequis cacheComponents) — golden path auth vérifié en build prod. ⑤ **Lot E** : `display: 'optional'` sur les 3 familles décoratives (Space Grotesk/Instrument Serif/Archivo — familles intouchées, seule la stratégie de chargement change) → zéro layout-shift de swap ; arbitre CLS = Speed Insights J+3.

**Vérification** : rituel CI-mode par lot (`GITHUB_ACTIONS=true TZ=UTC` vitest + tsc + build) ; auth e2e prod-build sur H. CI GitHub des 5 merges (+ `8697b2b` Lot 1bis) : **vertes** (confirmées via l'API le 19/07).

**Aussi (après-midi)** : Lot 1bis livré (`8697b2b` — getClaims local, les signing keys étaient DÉJÀ ECC) ; décisions Rudy exécutées : solos = page SOLO canonique (Lisa/Jennie/Taemin/Hwasa/Solar, 307 vérifiés), suction-mj→astro-mj + NCT liés (`duplicate_person_candidates` = 0), épisodes fantômes MB 19/26 juin masqués (404 vérifié).

## 2026-07-18 — Round « Infrastructure & Data » : 11 lots (région, images, data-health, canonical, aliases, épisodes, roster watch, catalogue, calendrier client, fil Reddit, polish)

**Branche/commit** : 11 merges → `main` : `perf/region-auth-roundtrips` (`bc8fcf4`), `fix/member-image-pipeline` (`6aee9cd`), `feat/data-health` (`1bb97f4`), `fix/person-canonical-linking` (`80c24f2`), `feat/group-aliases-stage-matching` (`1b7b0fc`), `fix/episode-backfill` (`8075744`), `feat/predebut-roster-watch` (`7bab384`), `feat/mv-catalog-depth` (`9b2cc5a`), `perf/streaming-cwv` (`d244d14`), `ui/comment-thread-rail` (`65cfaca`), `ui/polish-rails-hover-back` (`69dc672`). Migrations **0061** (`groups.name_aliases`) et **0062** (`sources.last_deep_scan_at`) appliquées via MCP.

**Quoi** : ① **Perf infra** : fonctions Vercel épinglées `cdg1` (Paris — Supabase est à `eu-west-3`, chaque requête traversait l'Atlantique depuis `iad1`) + `getViewer()` mémoïsé (4 allers-retours auth/nav → 1) + Speed Insights. ② **Images** : normalisation sharp (≤800 px webp q80) sur les 3 chemins self-host — la photo SuA pesait **17,2 Mo** (Cloudinary fetch refuse >10 Mo → avatar cassé) ; 856 objets retraités (**~2 Go gagnés**) ; photos membres IMMÉDIATES à la création de groupe (la rotation ~100/j laissait idntt sans avatars un jour entier). ③ **Data-health monitor** : 12 checks des classes d'erreur connues (photos, objets lourds, catalogues maigres, numéros/stages d'épisodes, titres placeholder, rosters squelettiques, doublons de personnes…), page `/admin/health` + résumé quotidien scrape_log via le cron monitor — le mécanisme anti-« ça revient sans cesse ». ④ **Personnes canoniques** : `isSamePerson` (real_name OU birthday+stage, garde anti-homonymes née du dry-run réel : NewJeans Minji ↔ Dreamcatcher JiU = deux « Kim Minji ») + auto-lien à l'ingest + sweep : `uau-sua/jiu/yoohyeon` → rows Dreamcatcher (redirect 307 vérifié, page unique par personne). ⑤ **Aliases** (0061) : hangul officiel + « membre facturé » (« Ice Cream - 연준 » = slot TXT) dans le matching lineups ET stage-links → Music Bank du 17/07 : 12/15 → **15/15 stages**. ⑥ **Épisodes** : numérotation par AUTORITÉ Wikipedia (Chart winners) — le carrd était décalé (le « 1295 » du 17/07 = **épisode 1299**) : 9 comblés + 4 corrigés, validateur qui refuse une autorité incohérente (cas réel Music Core #952 dupliqué) ; le cron ne peut plus écraser un numéro existant ; backfill stages passés (fenêtre paramétrable + pagination profonde early-stop) : **+82 stages** (89 units). ⑦ **Roster watch** : re-scrape fandom append-only des (pre)debuts ≤30 j dans le cron quotidien — testé en réel : OURBIRTHDAY +2 membres (Baby, Achiraya) avec photos ; upgrade de titre placeholder dans comeback-ingest (« X debut » → vrai single, 6 cas en prod) ; debut ingest passe `tentative` (la fusion near-dup peut promouvoir) ; garde MusicBrainz pays (les 4 « membres » italiens d'ANTARES venaient du groupe eurodance homonyme). ⑧ **Catalogue MV** : sweep budgété (12 seedés, Catch The Young +13), cron discovery 3→10/lundi seuil ≤5, deep re-scan rotatif des sources (0062) — UNIS 4→6 MVs + fix cap silencieux 1000 rows du count, dédup sources par channel_id (7 paires purgées), garde anti-homonyme discovery (hits antérieurs au debut = pas de seed). ⑨ **Calendrier client** : changement de mois SANS navigation URL (route `/api/calendar/month` CDN 5 min, cache mémoire, prefetch adjacents, `replaceState`) + grille groups en `content-visibility:auto` sous la fold. ⑩ **Fil commentaires v4 Reddit** : rail sous l'avatar longeant TOUT le commentaire (enfants compris), clic = repli — vérifié au browser (géométrie + interactions). ⑪ **Polish** : /mv en 3 colonnes (catalogue du groupe en rail droit sticky), BackButton avec `fallbackHref` (nouvel onglet → destination naturelle), token `--hover` lisible sur les 2 thèmes (12 call-sites — `--muted` ≈ `--card` rendait les survols invisibles).

**Data one-shots** : OURBIRTHDAY = single « Hungry (Side A) » (Soompi 16/07) + « Yu » (mis-capture) retiré ; ANTARES purgé des 4 rows italiennes ; idntt **vérifié à 20 membres réels** (MODHAUS — la suspicion « sur-capté » du 17/07 était fausse) ; liens canoniques restants (Taemin/Jennie/Hwasa/Solar solos, NCT units, suction-mj) en ATTENTE de décision Rudy (direction canonique = choix produit).

**Vérification** : vitest 727 verts + build par lot ; prod : header `cdg1::` ✓, SuA 43 Ko + redirect ✓, MB 1295 15/15 (oembed) ✓, /admin/health = burn-down du round. **Incident CI** : rouge de `8075744` à `65cfaca` (e2e `link`→`button` du pager calendrier + prettier post-eslint-fix) — corrigé en fin de round, cf. commit suivant.

**Décisions** : releases à 18:00 KST = **correct et sourcé** (standard digital coréen, réforme Gaon 2017 ; les dates sans heure affichent déjà « Time TBA ») ; hébergeur : **on reste Vercel + Supabase** (le problème était la région + l'architecture, pas la plateforme) ; sub-units = canonical linking, pas de remodelage join-table.

## 2026-07-17 — Round de retours #2 : 7 lots (profil, admin, romanisation, couverture, page épisode)

**Branche/commit** : 6 merges → `main` : `fix/profile-admin-search-quick-wins` (`7b232af`), `fix/profile-picker-full-list` (`3f11a04`), `feat/romanized-titles` (`9bcb93a`), `feat/lineup-unmatched-pipeline` (`b235cc1`), `feat/musicbrainz-enrichment` (`fa47bc3`), `chore/lot-m-channels` (`05e0b93`) + **`feat/show-episode-page` (`43e08e8`, poussée, MERGE EN ATTENTE de la migration 0060** — MCP Supabase indisponible en fin de session). Décisions Rudy : one-shot + pipeline durable pour les artistes hors-app ; enrichissement MusicBrainz automatique.

**Quoi** : ① **Profil** : ratings → Liked MVs → Followed groups ; picker bias/favorite = liste COMPLÈTE (le cap `.slice(0,60)` coupait à « Chanelle Moon », rang 60/841 exact — prouvé SQL) en rendu incrémental (sentinelle IntersectionObserver), vignettes croppées (le bucket `member-photos` contournait le faceCrop d'Avatar → 60 images pleine résolution), useDeferredValue. ② **/admin/debuts** ne crashe plus (payload minimal `{reason}` des rows auto-écartées déréférencé sans garde — row BOYNEXTDOOR dans la fenêtre ; type union honnête + affichage compact du reason) + section « Lineup unmatched ». ③ **Recherche header** : les 32 solistes n'apparaissent plus en double — le segment groupes résout le membre canonique (href /artists/, photo self-host) et déduplique le segment Artist. ④ **Romanisation** (renversement assumé) : quand la chanson est hangul avec glose latine, la glose seule s'affiche (« NEMONEMO », ~600 MVs) ; garde-fous feat./sans-glose/déjà-latin ; 3 canoniques Yena renommés au format glosé en prod (le cron INSERT-only ne réécrit jamais un titre). ⑤ **Pipeline hors-app durable** : migration 0059 `lineup_unmatched` (deny-all RLS) + collecteur anti-bruit dans scrape-music-shows (persistance best-effort) + file admin avec Create-via-fandom/Ignore. ⑥ **MusicBrainz dans createFromPayload** : liens officiels (13 clés LinksBar par domaine) + membres/birthdays (noms MB souvent hangul → match par sort-name ; throttle 1,1 s ; jamais d'enrichissement sur match ambigu). ⑦ **One-shot Lot M** : 15/18 récurrents créés (TRENDZ avec « On My Knees », GIRLSET, idntt, UAU, IDID, ASCENDER, USPEER, ANTARES, OMEGA X, CLASSy, I.MET.U, AtHeart, UDTT + solistes Jang Haneum, Baek A Yeon) — dossiers complets vérifiés SQL (image self-host 15/15, jusqu'à 9 liens MB, birthdays où MB les a, ~50 MVs backfillés) ; discovery ciblée → chaînes TRENDZ/OMEGA X/UAU (compagnie Dreamcatcher) mappées + promotion monitored ; échecs fandom (Hat:q, GABEE, Ayumu Imazu) et ASCENDER → file durable/cron lundi. ⑧ **Page épisode** (branche) : table `show_episodes` (row stable par show+jour KST, backfill 196 rows) + `comments.episode_id` (check exactement-une-cible), commentaires généralisés (insert MV tolérant à la migration), route `/show/[show]/[day]` (logo, n°, lineup, stages, discussion), routage music_show → page épisode (évolution ledger « stage links »), grouping : les rows à stage_url fusionnent désormais.

**Vérification** : 722 tests verts, CI verte sur les 6 merges (db-repro a validé 0059 sur base fraîche), sondes Playwright prod : recherche « yena » → 1 profil /artists/yena ✓, page Yena → NEMONEMO/Hate Rodrigo sans hangul ✓.

**Restes** : appliquer 0059 + 0060 en prod (MCP down) puis merger `feat/show-episode-page`, dispatch scrape (upsert épisodes) et vérifier /show/inkigayo/2026-07-19 ; membres idntt à élaguer (20 — l'infobox fandom a sur-capté) ; sweep --thin à poursuivre (~28 groupes ≤ 1 MV restants).

## 2026-07-17 — Round de retours Rudy : 7 lots (lineups, notifs, UI, couverture MV)

**Branche/commit** : 7 merges → `main` : `fix/aggregator-future-coverage` (`7448f2d`), `fix/ui-quick-wins` (`0d7a4f7`), `feat/comment-rail-v3` (`f6baa0f`), `feat/lineup-full-calendar` (`6e0906a`), `feat/groups-client-tabs` (`24307d4`), `feat/notif-wording-schedule` (`098847d`), `chore/mv-coverage-sweep` (`f0f9b47`). Plan approuvé (4 décisions actées avec Rudy : notifs post-scan, titre event-led, histogramme demi-barres, lineup complet au calendrier).

**Quoi** : ① **Aggregator music-shows** : `wellCovered` exige un lineup daté d'aujourd'hui-KST+ — le carrd périmé (épisode passé) masquait le board SBS qui publiait déjà l'Inkigayo 1318 du 19/07 ; sources injectables (les tests exercent la vraie logique, le helper dupliqué divergeait depuis le 12/06). **Vérifié prod** : ép. 1318 ingéré via fallback `sbs-inkigayo` (6 groupes matchés) — 1er run silencieusement vide (fetch Jina transitoire, ni erreur ni usage loggés), 2ᵉ run OK. ② **Histogramme notes** : 20 demi-barres (un 8.5 a SA barre — `Math.ceil` le comptait dans le 9) ; footer MV « dropped 1mo ago · date » → date seule. ③ **Fil commentaires v3** : rail continu pleine hauteur = exactement la zone repliable (le tronc v2 disparaissait pour une racine à 1 réponse, cas par défaut). ④ **Lineup** : « A, B, C & 7 more » (fini le « +7 ») partout ; liste de jour du calendrier = lineup COMPLET multi-ligne (`lineupDisplay="full"`). ⑤ **Groups/Solo 100 % client** : les 2 jeux préchargés, switch `useState` + `replaceState`, zéro requête au clic (vérifié `next start` local), deep-link `?tab=solo` conservé. ⑥ **Notifs** : titre daily event-led (« aespa — KISS N TELL · today », l'OS affiche déjà « from KStage »), body étiqueté par jour dans le fuseau de l'abonné, horaires déplacés APRÈS le scan du soir (digest 10:30 UTC, alertes 10:45, copy day_of « Out now »), bloc explicatif des 2 flux dans /account (`DIGEST_SEND_UTC` miroir de crons.yml). ⑦ **Couverture MV** : YENA + Stone Music (Hate Rodrigo + 4 MVs d'ère récupérés, 3 doublons cross-chaîne + 1 « MV 톺아보기 » masqués) ; mode `--thin` du script discovery (33 groupes ≤ 1 MV) — 82MAJOR et 8TURN mappés/backfillés (0→8 MVs chacun) ; cron discover-channels élargi à tout catalogue fin + rotation hebdo déterministe.

**Pièges appris** : le browser pane ne révèle jamais le contenu streamé (`loading.tsx` = boundary Suspense) des pages localhost — dev ET `next start`, vieux code inclus ; discriminant : /mv (sans loading.tsx) marche. Vérification interactive → retirer temporairement le boundary et rebuilder, ou tester la prod déployée. PowerShell mange la virgule de `--slugs=a,b` (quoter). Une source seedée sans backfill profond peut rester à 0 MV (le cron ne pagine que la tête de playlist).

**Restes** : 31 groupes ≤ 1 MV à balayer (`--thin --limit=20`, ~4 100 unités/passe) ; matching hangul-only (« 선미 » ne matche pas Sunmi dans les lineups SBS) ; fetch broadcaster silencieusement vide (pas d'erreur loggée) — les deux consignés au BACKLOG.

## 2026-07-17 — Nuit de vérification : timezone anniversaires, favicon.ico, lisibilité des push

**Branche/commit** : `fix/viewer-tz-coherence` (merge `1278bbc`), `fix/favicon-ico` (merge `9b1e06d`), `fix/notif-readability` (merge `1fa9d5c`) → `main`. Demande Rudy (nuit) : vérifier ① le décalage D-1 des anniversaires vs D-DAY des music shows, ② la cohérence des logos sur toutes les surfaces, ③ la lisibilité des notifs.

**① Timezone (bug confirmé en prod, vue Europe/Paris)** : la grille du calendrier groupait en fuseau viewer pendant que les rangées `QueueRow` retombaient sur le **défaut KST** (prop `timeZone` non passée — calendrier, fiche groupe, search, landing) → « Music Bank D-DAY » et « Taemin — 33 D-1 » dans la **même cellule du jour**. Cause profonde double : (a) défaut `'Asia/Seoul'` silencieux sur QueueRow/NextDropCard, (b) les **anniversaires sont des dates pures** ancrées à minuit KST puis day-keyées comme des instants → glissement à J-1 partout à l'ouest de Séoul (Wonwoo 17/07 rangé sous le 16). Fix : `eventDayKey`/`eventDDay`/`groupEventsByEventDay` (anniversary = date civile lue en KST, le reste = jour local du viewer), `timeZone` **requis** (le compilateur attrape les oublis futurs — c'est le mécanisme, pas le symptôme), rangées anniversaire sans heure ni countdown, ticker en fuseau viewer, fenêtre des anniversaires calée sur le jour civil du viewer. **Décision sémantique** : un anniversaire s'affiche sur sa **date civile** dans tous les fuseaux (aligné iCal all-day + ledger « birthday = date pure ») — PAS sur l'instant du flip minuit-KST converti (qui aurait mis Taemin 18/07 en D-DAY le 17 à Paris et Wonwoo sous le 16). Vérification : cas réels Wonwoo/Taemin en tests (date.test, calendar-month.test), 678 tests + build verts, prod re-curlée après déploiement.

**② Logos (audit agent, 15 surfaces)** : identité cohérente par construction (tout est régénéré du même markup K par `generate-icons.mjs`, badge Android bien monochrome, manifest/OG/apple-icon 200). **Un seul vrai défaut : `/favicon.ico` 404** (Safari macOS ignore les favicons SVG ; crawlers/unfurlers GET en aveugle) → cible ICO 16/32/48 (entrées PNG) ajoutée au générateur, `src/app/favicon.ico` committé. Mineurs consignés sans action : `purpose "any maskable"` combiné, `themeColor` figé sombre, pas de splash iOS.

**③ Notifs (audit agent + fixes)** : `send-digest` passait le **titre brut** (« fromis_9 — fromis_9 2nd Album – Glow ME (2026) ») → `displayEventTitle` comme le flux comeback ; `sendPush` sans TTL = défaut web-push **4 semaines** → un « Today: … » périmé pouvait arriver des jours après → `TTL 72 000 s (20 h)` + `urgency: normal` ; titre daily « Today in k-pop » mensonger (fenêtre 48 h) → « **Today & tomorrow in k-pop** ». Restes consignés au backlog (non codés cette nuit, décisions produit) : toggle « Birthdays & anniversaries » **mort** (aucun event anniversary ne passe par la table `events` que lisent les crons), capture du fuseau à l'abonnement (l'unique abonné réel a `timezone NULL` → push en jour KST), body comeback type-aware, jours dans le weekly digest.

**Branche/commit** : `feat/monitoring` (merge `297391c`) → `main`. Décision Rudy : alertes via **GH Actions (email natif) + carte admin**. **Quoi** : ① Module pur `src/lib/monitoring/health.ts` (8 tests) — contrat d'alerte de l'audit §6.3 : 2 runs consécutifs non-`ok` d'une même source ; music show à J-1 sans données (**promotion** de `details.stale_alerts` déjà calculé par le scraper — pas de ré-implémentation) ; source critique sans run `ok` depuis 2 × sa cadence **ou jamais loguée** (couvre le cron mort et le `logScrapeRun` silencieusement cassé). Cadences : music_shows 12 h, le reste 24 h ; wikipedia/fandom_debuts/images non-critiques (règle 1 seule). ② Route `GET /api/cron/monitor` (CRON_SECRET, **read-only**) : alerte → 500 → `exit 1` du step curl → run GH Actions rouge → email — le trou « `partial` = HTTP 200 = run vert = invisible » est fermé. Échec du monitor lui-même → 500 aussi. Anti-spam : pas de dédup (1 run/jour = 1 email/jour max par problème persistant). ③ Schedule `30 13 * * *` (22:30 KST, après le dernier scrape du jour) + option `workflow_dispatch`. ④ Carte **« Source health »** dans `/admin` (`getSourceHealth`, `requireAdmin` + service role — même évaluation que le monitor) : chip statut, dernier run, alertes par famille = la **fraîcheur par famille** de l'audit §7.6. ⑤ Le « last updated » global de la landing n'était plus affiché → champ mort `lastScrapedAt` retiré de `getSourcesStatus` (count via `head: true`). **Vérification** : typecheck + lint + prettier + **615 tests** + `next build` verts ; route appelée en local contre la prod (read-only) → **500 avec 2 alertes VRAIES** : `notify_comebacks`/`send_digest` jamais logués — normal, leur logging arrive avec le Lot 4 déployé aujourd'hui et leurs crons ne tournent que demain matin. **Bootstrap assumé** : le run monitor d'aujourd'hui 13:30 UTC enverra UN email GitHub, se résorbe dès les runs de demain. **Phase 1 (contrat de confiance) : close** — gate de sortie couvert : tz multi-fuseaux (3a/3a-polish/3b), zéro faux push + idempotence (Lot 4), alertes sur error/partial répétés (Lot 5), aucune classe de faux event éligible au push (hidden/cancelled filtrés + contrat tentative testé).

## 2026-07-16 — Phase 2 Lot 5 : consolidation typographique légère — **Phase 2 close**

**Branche/commit** : `feat/typo-light` (`76b6de4`, merge `9109bf6`) → `main`, **mergé après review visuelle Rudy sur la preview Vercel de la branche** (process bloquant respecté). **Quoi** : consolidation des tailles arbitraires **~20 → 10 niveaux** (audit §8.2), familles intouchées (décision Rudy). Mapping mécanique : plancher micro-labels **9 px** (7/7.5/8/8.5 → 9), 9.5 → 10 (dont `.label-data` en CSS), 10.5 → 11, 11.5 → 12, 12.5 → 13, 15 → 14, 30/34 → 32 ; conservés : 9/10/11/12/13/14/17/21/32/150 (artist-hero décoratif). 21 fichiers, ±35 lignes. **Vérification** : 648 tests + build verts ; review preview Rudy OK ; CI verte par merge ; re-run Lighthouse post-Phase 2 consigné dans `docs/PERFORMANCE_AUDIT.md`.

**Phase 2 (activation / simplification UX / analytics) : CLOSE.** Les 12 actions de l'audit §12 livrées en 5 lots : analytics first-party + dashboard + baseline perf (Lot 1), funnel d'activation orienté calendrier (Lot 2), UX mobile + fallbacks explicites + labels honnêtes (Lot 3), passe a11y (Lot 4), typo (Lot 5). Gate de sortie « un testeur atteint un calendrier personnalisé sans explication en < 2 min » : le parcours est raccourci (CTA 2ᵉ écran, recherche onboarding, « See your calendar ») et **instrumenté** (`signup_completed` → `calendar_opened` dans `product_events`) — la mesure réelle viendra des testeurs de la Phase 4. Prochaine étape : **Phase 3** (tiers de confiance Vérifié/Surveillé/Candidat + reproductibilité DB §9.2).

## 2026-07-16 — Phase 2 Lot 4 : passe d'accessibilité (finition §8.6)

**Branche/commit** : `feat/a11y-pass` (`34909f5`, merge `63ed15d`) → `main`. **Quoi** : ① **Skip-link** premier focus → `<main id="main" tabIndex={-1}>` (WCAG 2.4.1). ② **`PanelHeader` rend un vrai heading** (`as='h2'` défaut) — navigation par sections au lecteur d'écran, aspect strictement identique (preflight neutralise les styles h\*) ; **h1 sr-only sur la home connectée** (`/calendar` en avait déjà un dans `calendar-month.tsx:111` — l'affirmation « pas de h1 » du plan était périmée, vérifiée avant d'en créer un doublon strict-mode). ③ **`:focus-visible` global** (outline 2px `--ring`, couche base — les `outline-none`+ring existants gagnent) + ring sur l'input URL du feed iCal (seul vrai trou trouvé au grep). ④ **Ticker** : répétitions du marquee `aria-hidden` — une annonce n'est plus lue jusqu'à 8×. ⑤ **`prefers-reduced-motion` étendu à `.animate-pulse`** (skeletons). ⑥ **Contrastes thème clair vérifiés par calcul** (conversion oklch→sRGB→WCAG en script) : tout ≥ 4.85:1 sur carte blanche ✓, mais `--faint` 4.12:1 et `--teal` 4.18:1 **sur `--secondary`** → abaissés (L 0.55→0.52 / 0.53→0.51), ≥ 4.5:1 partout en usage texte. ⑦ **Histogramme de notes** : `role="img"` + liste `sr-only` par bucket, barres décoratives masquées. ⑧ **Cibles tactiles** : utilitaire `.tap-target` (extension verticale ::after en `pointer: coarse` — pas horizontale, elle mordrait les chips voisines) sur toggles mv-chart + pills drops ; chips calendar `min-h-6` (≥ 24 px, WCAG 2.5.8 AA — leur conteneur `overflow-x-auto` clipperait un ::after) ; pause ticker 32×30 = AA. Bottom-nav tardive au clavier : couverte par le skip-link, pas de déplacement DOM. **Vérification** : **648 tests** (5 nouveaux : PanelHeader heading ×3, ticker SR ×2) + build verts ; **26/26 E2E** smoke/search/feedback en mode CI local.

## 2026-07-16 — Phase 2 Lot 3 : UX mobile, fallbacks explicites, labels honnêtes (+ fix CI e2e)

**Branche/commit** : `feat/mobile-ux-labels` (`6babc4e`, merge `e069f00`) → `main`. **Quoi** : ① **Filtres avant la grille en mobile** (§8.5) : `MobileGroupFilter` (`lg:hidden`, chips My groups/All + disclosure contenant le `GroupFilter` existant) inséré avant les chips de `/calendar`, branché sur le **même** `CalendarFilterProvider` (zéro refetch) ; bloc Filters de la sidebar → `hidden lg:block`. _Ledger : la rangée scope avait été retirée (doublon desktop) — réintroduction mobile-only, là où la sidebar est sous la grille._ ② **Recherche header mobile** : `h-9 text-sm` + wordmark masqué < 380 px (l'input /search était déjà à 16 px depuis R8). ③ **Fallbacks globaux explicites** (§8.4) : prop `note` sur `PanelHeader` → « All groups » sur queue/This week en repli global, « Includes all groups » sur Fresh drops complété. ④ **Labels** (§8.7) : « Trending » → « **In the spotlight** » (le tri mesure l'imminence, pas l'audience) ; **Top rated** : `minCount` 1→2 + **nombre de votes `(n)`** affiché après le score (cumul avec la date R6, conflit ledger résolu). ⚠️ **Réalité prod vérifiée avant merge** : 0 event n'a ≥ 2 votes (6 × 1 vote) → le panel Top rated **disparaît** jusqu'aux premiers votes croisés — assumé (un chart à 1 vote est mensonger), réversible en un paramètre. ⑤ **Fix CI e2e** (rouge depuis le merge du Lot 2) : le double CTA landing violait le **strict mode Playwright** (`getByRole` → 2 éléments) → `.first()` sur les 3 sélecteurs de `smoke.spec.ts`. Reproduit et validé en local **mode CI** (`CI=1`, build prod servi par `next start`, 8/8 desktop+mobile — leçon `e2e_prod_build_ci` appliquée ; auth.spec jamais lancé en local, compte réel). **Vérification** : typecheck + lint + prettier + **643 tests** + build verts ; classe de sélecteurs auditée sur les 4 specs.

## 2026-07-16 — Phase 2 Lot 2 : funnel d'activation orienté calendrier (landing, onboarding, email)

**Branche/commit** : `feat/activation-funnel` (`f8ba40a`, merge `23e7f05`) → `main`. **Quoi** : ① **Landing réordonnée** (audit §8.3, aucune section redesignée) : promesse → preuve courte → **CTA au 2ᵉ écran mobile** (il arrivait plusieurs écrans sous la ligne de flottaison) → exploration (mur, previewRows déplacées dans « **More coming up** » avec action `Full calendar →`, 3 étapes, proof bar) → CTA répété en bas. Label « Happening on KStage right now » → « **Next up on KStage** » (l'event affiché est futur — §8.7) ; dot live→teal ; copie des 3 étapes alignée sur le réel (« Day before and day of » — le push announced n'existe plus). ② **Onboarding** (§12 action 3 « trouver SES trois artistes ») : liste complète (~140 groupes, top 30 affiché par défaut) + **recherche client** (`filterGroups` pure, casse/accents pliés), objectif « **Pick at least 3** » + compteur jamais bloquant, **étape finale « Your calendar is ready »** avec CTA primaire « See your calendar » → `/calendar` (décision Rudy : la home reste la sortie secondaire) — le toast est remplacé par cet écran qui cape la promesse. ③ **Email de bienvenue** : CTA principal « Open your calendar » → `/calendar`, liens `/groups` + `/account` (notifications). **Vérification** : ordre DOM SSR strict vérifié par curl (promesse < preuve < CTA < mur < More coming up < proof < CTA bas) ; **652 tests** verts dont 10 nouveaux (séquencement grid→notifs→done→/calendar en jsdom, recherche au-delà du top 30, skip, filterGroups, contrat welcomeHtml) + build. Le parcours signup→calendrier est maintenant **mesuré** par les events du Lot 1 (`signup_completed` → `calendar_opened`). **Pièges** : cache Turbopack `.next/dev` périmé après un gros diff (« Cta is not defined » alors que build+typecheck verts) → purge `.next/dev` + restart ; RTL matche le nom accessible COMPLET (≠ Playwright substring) mais une regex non ancrée `/Group 1/` matche « Group 10 » ; jsdom sans `matchMedia` → shim pour IosInstallHint ; **`beforeEach(() => mock.mockReset())` sans accolades = teardown fantôme** (le mock retourné est rappelé après le test).

## 2026-07-17 — Phase 3 Lot 4 : provenance des fallbacks, fusion des annonces, Jina durci, chaînes impaginables

**Branche/commit** : `feat/scraper-robustness` (`5c762b8`, merge `29a96fb`) → `main`. **Quoi** : ① Migration **0058** : 6 rows sources broadcasters versionnées ; `SourceScraper.sourceUrl` ajouté ; la route music-shows pose **`source_id` = le provider réel du lineup** (insert + time-shift), `source_url` reste l'URL carrd (clé d'idempotence, leçon 0040). Vérifié : la route charge le carrd par URL, pas par type — les 7 rows `music_shows` ne cassent pas le `maybeSingle`. ② **Fusion des annonces plus précises** : `resolveNearDup` pur — un candidat `confirmed` (kpopofficial, heure exacte) **promeut** la `tentative` existante (wikipedia, minuit KST) au lieu de la jeter (UPDATE start_at/status/image-si-absente, `source_url` intouché, compteur `upgraded`, idempotent au 2ᵉ run). ③ **Jina durci** (minimal honnête — un fallback fetch-direct exigerait de réécrire 5 parsers markdown) : `fetchViaJina` partagé, timeout 25 s + 1 retry, clé `JINA_API_KEY` **optionnelle** (décision budget Rudy), erreurs préfixées `jina:` pour le monitor. ④ **Chaînes impaginables** (SUCTION/1theK > 20k uploads) : `scrapeGroup` accepte `opts.uploads` (injection, 2 lignes) + `scripts/backfill-mv-search.ts` (search.list ciblé → LE pipeline existant, zéro duplication) — one-shot manuel, jamais en cron ; SCRAPING §7 coché. **Vérification** : 671 tests (5 resolveNearDup) + build verts ; 7 rows music_shows en prod ; le run scrape-music-shows suivant exerce la provenance naturellement.

## 2026-07-17 — Phase 3 Lot 3 : découverte de chaînes hebdo + création récupérable + gate testé

**Branche/commit** : `feat/candidate-pipeline` (`6f2be23`, merge `3ba19b1`) → `main`. **Quoi** : ① Lib `channel-discovery.ts` (le one-shot devient un wrapper CLI) : `filterMvSearchHits` pur, `discoverChannelsForGroup` (~205 unités), `seedAndBackfillChannel` — **garde ≥ 2 MVs title-matchés** pour le seed auto (1 seul = revue, jamais seedé), **promotion candidate → monitored**, backfill immédiat. ② Cron **hebdo** `discover-channels` (lundi 11:00 UTC) : cibles = groupes < 3 MVs visibles ET (debut < 180 j OU candidate — le chemin de sortie de quarantaine), budget 3 groupes/run (~650 unités/10k quota), monitoring 168 h non-critique. ③ **Création récupérable** (pas de RPC : Storage non-transactionnable, dérive TS↔SQL, et le bouton admin devient retry=resume gratuitement) : `createFromPayload` reprend une création interrompue (resume par nom, membres par différence, source tolérante, event idempotent), `stepErrors` remontées en scrape_log. ④ Score/quarantaine minimal : `debutGateDecision` pur extrait + **`deezerFans` persisté** dans le payload (la revue admin voit le signal). ⑤ **GATE DE SORTIE Phase 3 testé dans les deux sens** : fiable → `{autoCreate, monitored}` + MV youtube_api notifiable sans intervention ; ambigu → pending, et `candidate` n'émet jamais rien des 2 builders. La garde `events-hidden` a attrapé un count sans filtre (corrigé — compter des MVs cachés fausserait « catalogue fin »). **Vérification** : 666 tests + build verts, CI verte.

## 2026-07-17 — Phase 3 Lot 2 : tiers de confiance internes + gates (notifs, sitemap, noindex)

**Branche/commit** : `feat/confidence-tiers` (`6dbbe5e`, merge `1a909ae`) → `main`. Décision Rudy : tiers **internes** (admin seulement). **Quoi** : ① Migration **0057** : enum `group_confidence` (`verified`/`monitored`/`candidate`) + `groups.confidence` — **backfill ajusté après pré-check prod** : les 5 groupes sans chaîne (Cherish, DK X Seungkwan, NCT JNJM, SUCTION, V8) ont roster complet + agence connue = des « Surveillés » légitimes, pas des ambigus → **`candidate` démarre vide** et se peuplera par les futures auto-créations (distribution : 166 verified / 5 monitored / 0 candidate). ② **Gate notifications** dans les builders purs (`passesConfidenceGate` partagé) : `candidate` jamais ; `monitored` seulement `confirmed` OU source `youtube_api` ; absent = historique — + filtre défensif côté routes. ③ **Gate SEO** : sitemap exclut les candidate (groupes + MVs) et **corrige l'incohérence pre-debut historique** (noindexé mais sitemappé) ; noindex sur `groups/[slug]` et `/mv/[slug]` candidate. ④ Auto-création (`debuts/ingest`) : `monitored` si chaîne vérifiée, sinon `candidate` — jamais `verified` d'emblée. ⑤ Admin : répartition des tiers + chip sur `/admin/debuts`. **Vérification** : 656 tests (13 tests contrat confidence sur les 2 builders) + build verts ; distribution prod vérifiée par SQL. **Rétro-fix embarqué** : 0044/0050 inséraient des members avec des **UUID groups de prod** → violation FK sur base fraîche (découvert par le job CI DB, diagnostic auto-posté) → jointure sur `groups` (no-op propre sur base vierge, prod inchangée).

## 2026-07-17 — Phase 3 Lot 1 : base fraîche reproductible + job CI DB

**Branche/commit** : `feat/db-repro` (`2d3fdba`, merge `5d0d011` + hotfix `f02be28`) → `main`. **Quoi** : ① Migration **0055** : index unique **partiel** `sources(url) where group_id is null` — depuis 0033, `unique(url, group_id)` ne dédupliquait plus les sources globales (NULL ≠ NULL) ; pré-check prod : 0 doublon. ② Migration **0056** : rows sources **structurelles** versionnées (kpopofficial, community, wikipedia) en **miroir exact des rows prod** — découverte au pré-check : elles existaient déjà en prod (insérées à la main via MCP, jamais versionnées), le scraper Wikipedia tournait donc déjà ; 0056 versionne l'existant, une base fraîche ne perd plus le fallback anti-SPOF (audit §9.2). ③ `seed.sql` réparé : les 10 `on conflict (url)` morts → `(url, group_id)` ; blocs structurels retirés (migrés en 0056). ④ `supabase/config.toml` + workflow **`.github/workflows/db.yml`** (path-filter `supabase/**`) : `supabase db start` + `db reset` = rejoue migrations + seed sur un Postgres jetable. **Le job a fait son travail dès son 1ᵉʳ run** : rouge sur les UUID prod de 0044 (la classe « migrations de contenu » que l'audit annonçait). **Innovation d'outillage** : les logs Actions étant illisibles sans auth (403, pas de gh CLI), le job poste le tail de son log en **commit comment** (API publique) — diagnostic autonome. CLI épinglée 2.109.1 (= génératrice du config.toml). **Vérification** : migrations appliquées prod (no-op vérifié : 1 row par type), CI verte ; le job DB vert est attendu au merge du Lot 2 (rétro-fixes 0044/0050 embarqués).

## 2026-07-16 — Phase 2 Lot 1 : analytics produit first-party + baseline perf

**Branche/commit** : `feat/analytics-baseline` (`439b982`, merge `a1068e0`) → `main`. Ouvre la **Phase 2 (activation/UX/analytics)**. Décision Rudy : **table Supabase first-party** (pas de PostHog ni Vercel Pro — les custom events Vercel exigent le plan payant). **Quoi** : ① Migration **0054 `product_events`** (17 events en CHECK fermé, `user_id` FK `set null` = suppression de compte → anonymisation sans perdre les agrégats, `anon_id` cookie first-party httpOnly `kstage_aid`, **ni IP ni UA**, dédup `day_key` once/daily par index unique partiel, RLS deny-all) — appliquée en prod, dédup vérifiée par SQL (2e insert → 0 row). ② Lib : vocabulaire fermé + `CLIENT_ALLOWED_EVENTS` (un client ne fabrique pas un `signup_completed`), `sanitizeProps` whitelist par event, `trackEvent` best-effort **no-throw** (l'analytics ne casse jamais un parcours). ③ **`POST /api/e`** (nom court : `/api/track` matche les listes adblock) : 204 systématique, rate-limit RPC connecté / cap 60/h par `anon_id` anonyme — vérifié en local : props `evil` filtrée, event interdit = 0 row, cookie posé. ④ Instrumentation des 17 events de l'audit §10.3 — la **north-star `calendar_opened`** (home connectée OU `/calendar`, follows ≥ 1, dédup 1/jour) passe par un composant client `TrackView` monté (jamais de side-effect RSC : le prefetch des `<Link>` gonflerait la mesure) ; « notification envoyée » lue des tables existantes (pas de double source). ⑤ `?src=push` sur les URLs de notification + **`sw.js` matche par pathname** (l'`includes()` d'avant ne re-focusait plus un onglet à l'URL nettoyée). ⑥ Carte **« Activation »** dans `/admin` : funnel 7/30 j, série north-star hebdo, recherches vides, notifs envoyées. ⑦ **Baseline Lighthouse prod** (`docs/PERFORMANCE_AUDIT.md`) : landing 62 / calendar 73 / mvs 54 (mobile) — **CLS 0.249 identique sur les 3 pages = cause partagée** à fixer post-Lot 5. **Vérification** : typecheck + lint + prettier + **632 tests** + build verts ; endpoint et dédup vérifiés contre la prod. **Piège vitest débusqué** (bissection) : `beforeEach(() => mock.mockReset())` sans accolades RETOURNE le mock → vitest l'exécute comme teardown → le mock est rappelé avec l'implémentation du test (un throw devient l'échec du test, attribué à la mauvaise ligne). Classe absente ailleurs (grep).

## 2026-07-16 — Phase 1 Lot 3b : push comeback dans le fuseau de chaque abonné

**Branche/commit** : `feat/notif-per-tz` (merge `410bb0a`) → `main`. Décision Rudy : **labels par fuseau, heures d'envoi inchangées** (l'envoi « matin local » via cron horaire reste une option post-bêta). **Quoi** : ① `resolveKind(event, now, timeZone)` calcule Today/Tomorrow via `localDayKey` dans le fuseau de l'abonné — « 🔥 Today » est enfin vrai chez lui. ② **Piège désamorcé** : `addDaysKey` repassait par `kstDayKey` ; porté naïvement à un fuseau négatif, le round-trip minuit-UTC rendait J-1 → réécrit en arithmétique pure sur la clé. ③ `buildComebackNotifications` : 7e param optionnel `timeZones` (map userId→IANA — propriété du user, pas du device ; défaut KST = comportement historique, fixtures intactes). Un même event peut être `day_of` chez l'un et `day_before` chez l'autre (voulu) ; la dédup `userId:eventId:kind` garantit toujours ≤ 2 push/event/user. ④ Cron : jointure `profiles.timezone` (validée `isValidTimeZone`), fenêtre `[now-1j, now+3j)` conservée avec preuve de couverture UTC-12→UTC+14 en commentaire. Abonnés sans réglage → KST (le cookie anonyme est hors de portée d'un cron — assumé, le réglage existe dans /account). ⑤ **Digest inchangé par décision** : son payload ne cite aucun libellé de jour (vérifié `digestLabels`), le titre est générique — rien à fuseauter. **Vérification** : typecheck + lint + prettier + **607 tests** (3 nouveaux : Séoul `day_before` vs LA `day_of` sur le même event, changement de mois en fuseau négatif, map vide = KST) + `next build` verts ; pas de déclenchement manuel du cron d'envoi (leçon `verify-automation-state-first`) — la logique jour/fuseau est entièrement unit-testée, la jointure est typecheckée.

## 2026-07-16 — Phase 1 Lot 4 : budget de notifications (announced coupé, digest idempotent, échecs comptés)

**Branche/commit** : `feat/notif-budget` (`ff511f2`, merge `8499dd4`) → `main`. Décisions Rudy : **couper le kind `announced`** (option la plus sobre) ; **pas de toggle par canal** (un seul canal push existe — YAGNI, le schéma `user_notification_settings.channel` reste prêt). **Quoi** : ① `announced` supprimé de `comebacks.ts` (`NotificationKind` = `day_before | day_of`, payload 🎉 retiré, champ `createdAt` mort supprimé) + la 2e requête events du cron (`created_at > now-24h`) — l'annonce vit dans le digest quotidien, le push est réservé aux échéances (audit §7.3 : jusqu'à 3 push/comeback + digests = trop). Les rows `event_notifications kind='announced'` restent (historique). ② **Idempotence digest** : migration **0053 `digest_log`** (`user_id, day_key UTC, edition, unique` — RLS deny-all même migration, pattern 0030/0024 ; appliquée en prod via MCP + types régénérés, vérifiée : RLS on + 1 policy). Granularité par **user** : un re-run ne renvoie qu'aux non-servis ; multi-device = 1 ligne ; `ignoreDuplicates` couvre la course inter-runs. Le builder reste pur (filtrage dans la route), `skipped` exposé dans le JSON. ③ **Échecs comptés** : `failed` (retour `sendPush`) dans les 2 routes + `logScrapeRun` sources `notify_comebacks`/`send_digest` (`ok`/`partial`/`error`, 500 si tout échoue → run GH Actions rouge → email) — c'est ce que lira le monitor du Lot 5. ④ **Tentative** : `events.status` projeté dans les 2 pipelines + politique documentée dans `comebacks.ts` (jour connu ⇒ day_before/day_of légitimes ; tout futur kind à heure précise devra exclure `isTimeTBA`, audit §7.5) + test-contrat (day_of émis, aucun payload ne cite une heure). **Vérification** : typecheck + lint + prettier + **604 tests** (3 tests announced retirés, 2 ajoutés) + `next build` verts ; table prod vérifiée par SQL ; **pas de déclenchement manuel du cron d'envoi** (leçon `verify-automation-state-first` : jamais tester un cron d'envoi réel). CI verte par merge.

## 2026-07-16 — Phase 1 Lot 3a-polish : dernières surfaces KST → fuseau du viewer

**Branche/commit** : `feat/tz-polish` (`320abbe`, merge `89ed423`) → `main`. **Quoi** : les sites d'affichage encore en `'Asia/Seoul'` dur passent au fuseau du viewer (prop `timeZone` **obligatoire**, résolue par `getViewerTimeZone()` dans chaque page — pas de défaut silencieux). ① Puces D-day `group-card` (relayé par `groups-grid`) + `trending.ts` (`trendingReason`/`pickTrending` param `timeZone`) depuis `/groups` et `/u/[username]`. ② Mois-année `mv-card` — parents traités en **classe entière** (l'explo en a trouvé 4 de plus que prévu) : `mvs-grid`, `collapsible-mvs`, `drops-grid`, `fresh-drops`, + rendus directs `groups/[slug]`, `artists/[slug]`, `mv/[slug]`. ③ `mv-chart` (Top rated, client → prop depuis `/mvs`). ④ Hero « Latest drop » `/mvs` (`formatKst` → `shortDate(…, tz)`, uppercase déjà porté par la CSS `label-data-inline`) et ligne « dropped » de `/mv/[slug]`. ⑤ **Birthday** : `members.birthday` est une date calendaire pure → format **UTC**, pas le fuseau viewer (un fuseau négatif afficherait la veille ; `'Asia/Seoul'` ne marchait que par chance). **Pourquoi** : reste cosmétique du Lot 3a — cohérence « in your timezone » sur toutes les surfaces. **Vérification** : SSR diffé par curl avec `tz=America/Los_Angeles` vs `Pacific/Kiritimati` → les D-day des events proches de minuit bougent d'un jour (D-7↔D-8, D-12↔D-13), les autres stables ; cookie anonyme toujours posé sans boucle ; test trending multi-fuseaux (D-1 Séoul = D-DAY Los Angeles) ; typecheck + lint + prettier + **605 tests** + `next build` verts. **À ne pas toucher confirmé** : ticker KST, `moderation-list` (admin, libellé « KST »), ingestion/idempotence scrapers. **Piège rencontré** : le lint `react-hooks/purity` interdit `Date.now()` dans un render RSC → passer `undefined` et laisser le défaut de la lib.

## 2026-07-15 — Phase 1 Lot 3a : timezone par viewer (réglage + affichage)

**Branche/commit** : `feat/viewer-timezone` (`1bec8a2`) → `main`. Décisions Rudy : anonyme via **cookie navigateur** ; ticker gardé **KST**. `profiles.timezone` était **morte** (jamais écrite). **Quoi** : ① `getViewerTimeZone()` mémoïsé (`src/lib/profiles/timezone.ts`) : profil → cookie `tz` → défaut KST, avec `isValidTimeZone`. ② Réglage : `<select>` IANA dans Account + `updateProfile` écrit `profiles.timezone` (validé). ③ Anonyme : `TimezoneCookie` (Client Component au layout) détecte le fuseau navigateur, pose le cookie `tz` + **1 seul** `router.refresh` (garde anti-boucle) → « in your timezone » tenu sans compte. ④ Threading du fuseau résolu vers home (hero + queue/week), **calendrier** (`calendar-month` via `CalendarEvents`), `groups/[slug]` ; ticker reste KST explicite. Les primitifs `date.ts` (`localDayKey`/`formatDDay`/`groupEventsByDay`) acceptaient déjà un `timeZone`. **Pourquoi** : tenir la promesse « in your timezone » de la landing (exigence lancement international). L'heure PRIMAIRE était déjà correcte via `LocalTime` (navigateur) ; ce lot corrige D-day, regroupement par jour et calendrier côté serveur. **Vérification** : cookie `tz=Europe/Paris` posé en preview (anonyme), **pas de boucle**, 0 erreur console ; formatage tz-aware unit-testé (`formatDDay` Paris vs Seoul) ; threading typecheck-enforcé (props requises) ; 604 tests + build verts. **Différé** (lot polish, cosmétique) : puces D-day `group-card`/`trending`, mois-année `mv-card`/`mv-chart`, birthday. **Reste** : Lot 3b (push/digest par abonné), Lots 4-5.

## 2026-07-15 — Phase 1 Lots 1-2 : `hidden` filtré partout + dates `tentative` honnêtes

**Branche/commit** : `fix/hidden-everywhere` (`cd5be20`) + `fix/tentative-dates` (`e96893b`) → `main`. Début de la **Phase 1 (contrat de confiance)** ; 2 lots contenus livrés (cartographie par 2 agents Explore avant édition).

**Lot 1 — `events.hidden` partout** : un event masqué depuis l'admin fuyait encore vers **13 lectures publiques** (push, digest, iCal, sitemap, page MV directe/JSON-LD, Top Rated, 4 compteurs, 2 images OG). Aucun helper commun n'existait → `.eq('hidden', false)` inline sur chaque call-site (+ `.eq('events.hidden', false)` sur le join top-rated, même pattern embedded que le `.in('events.type', …)` voisin). RLS écarté (basculer `events` en `hidden=false` casserait la vue admin — allowlist applicative sans rôle DB). **Garde anti-régression** `tests/contracts/events-hidden.test.ts` : scanne chaque `.from('events')` de `src/` et échoue si une lecture non-exemptée oublie `hidden` — la classe de bug elle-même. Admin + écritures exemptés explicitement.

**Lot 2 — dates `tentative` honnêtes** : un `tentative` sans heure est stocké à **minuit KST** (heure technique) ; l'app affichait « 00:00 KST » + countdown seconde (**20 events réels** concernés, ex. albums annoncés sans heure). Prédicat `isTimeTBA` (`status='tentative'` **ET** minuit KST — exclut les slots music-show à l'heure réelle) → « Time TBA » + suppression du countdown sur `next-drop-card`/`queue-row`/`event-card`/`landing` ; **D-day conservé** (le jour est connu, honnête).

**Vérification** : typecheck + lint + prettier + **604 tests** (dont garde hidden par-occurrence + 4 `isTimeTBA`) + `next build` verts ; 20 events tentative-minuit confirmés en prod (le fix s'applique au réel) ; CI verte par merge. **Reste Phase 1** : Lot 3 timezone bout-en-bout (décisions : anonyme→cookie, ticker), Lot 4 budget notifs, Lot 5 monitoring.

## 2026-07-15 — Phase 0 (suite) : dérive doc résorbée, sémantique dates & tiers, domaine canonique

**Branche/commit** : `docs/phase0-alignment` (`e6cd54b`) + `fix/canonical-domain` (`afd4c96`) → `main`. **Quoi** : le reste de la Phase 0 après le contrat produit. ① **Dérive doc** (`SCRAPING.md` : « Crons Vercel » → **GitHub Actions** avec les vrais schedules, music-shows 2×/j ; About : « Suggest button » → « Feedback link » du footer). ② **Sémantique des dates** définie dans `PROJECT.md` (3 états : date+heure exactes / heure TBA / `tentative`=minuit KST technique). ③ **Niveaux de confiance** définis (Vérifié / Surveillé / Candidat) — cadre la Phase 3. ④ **Domaine canonique unifié** : `resend.ts` pointait ses liens email vers `https://kstage.app` (non servi, liens cassés) alors que tout le reste est sur `https://kstage.vercel.app` ; cause racine = `SITE_URL` dupliqué en 4 fichiers → centralisé dans `src/lib/site.ts`, importé partout. **Pourquoi** : finir l'alignement promesse↔réalité de la Phase 0. **Vérification** : `source_url` (SCRAPING) et README « Live: » laissés tels quels (corrects, **faux positifs de l'audit** écartés après lecture du code) ; typecheck + eslint + prettier + tests iCal + contract-test verts ; CI verte par merge. **Décision Rudy** : rester sur `kstage.vercel.app` (`kstage.app` réservé à un éventuel domaine custom en Phase 5).

## 2026-07-15 — Contrat produit public honnête (lives retirés des claims, hero/CTA)

**Branche/commit** : `codex/public-product-contract` → `main` (merge `516f93e` ; commits `df13d0f`/`feca5dd`/`34f50d6`/`52b5e00`). **Quoi** : premier contrat produit bêta honnête, 4 tâches TDD (plan `docs/superpowers/plans/2026-07-15-public-product-contract.md`, exécuté d'abord par un agent codex, fini et livré ici). ① Hero CTA = vrai contrôle Follow/Following (`notify-cta.tsx` : `aria-pressed` + optimistic + toast générique) — fin du « Notify is on » trompeur (suivre un groupe n'implique jamais permission/abonnement push). ② Hero réservé aux vrais comebacks via `findHeroEventIndex` (`src/lib/events/hero.ts` : `mv`/`release`/`music_show`). ③ Prefs notif = 4 catégories visibles (`mv`/`release`/`music_show`/`anniversary`), ligne Lives retirée de l'UI. ④ Copie publique + docs alignées (README, layout, manifest, About, email, KSTAGE_BRIEF, PROJECT) : plus aucune promesse « live ». **Pourquoi** : cœur de la **Phase 0** (vérité produit) de la roadmap 0→5 — chaque promesse publique doit correspondre à un comportement réel avant la bêta. **Vérification** : compat interne `live` conservée partout (enum, migrations, `labels.ts`, `href.ts`, `youtube.ts`, historique) ; test de contrat `tests/contracts/public-copy.test.ts` garde contre la réintroduction ; typecheck + lint + prettier + **589 tests** + `next build` verts ; audits `rg` propres ; **code review APPROVE** (aucun bloquant ; 1 note LOW : toast possible pendant un redirect de session expirée = compromis assumé). **Décisions** : `live` reste un type interne pour l'historique, jamais une catégorie de lancement ; follow et notifications = deux capacités séparées.

## 2026-07-14 (Prêt-à-lancer) — Groupes vides remplis, premium neutralisé, audits sécu/robustesse/E2E

**Rudy : « quel serait le programme pour avoir une appli propre et prête à lancer ? ». Plan en 5 vagues (approuvé, arbitrages : paquet propre complet + neutraliser le premium). Résultat : 2 vagues de CODE livrées (data + premium), 3 vagues d'INVESTIGATION concluant que l'app est déjà en bon état — 2 merges.**

1. **Data — groupes sans membre (le seul vrai trou bloquant)** (`data/fill-empty-groups`, commit eb6688f) : 8 groupes affichaient une page artiste **vide**. Recherche vérifiée adversarialement (workflow **16 agents** : MusicBrainz + ja/ko.wikipedia + fandom + kprofiles, reconstruction double-source par entité, ancres de désambiguïsation pour écarter les homonymes). **45 membres seedés** (`scripts/roster/fill-empty-groups.ts`, data figée = reproductible, idempotent) → **0 groupe vide**. Découverte : **4 groupes mal classés `is_solo=true`** — ADYA (girl group 5), ARrC (boy group 7, **dissous 2026-06-23**), KISEO (girl group 4, re-debut d'IHOTEU), SUCTION (co-ed 4) — corrigés en groupe. `&TEAM`(9)/KiiiKiii(5)/MEOVV(5)/NCT WISH(6) complétés. Birthdays → anniversaires auto (vérifié : Ryo D-20 sur la page NCT WISH). **Photos** : `refresh-images --stale` → **45/45 nouveaux membres photographiés** (couverture **855/864 = 98,96 %** ; 9 résiduels = classe connue sans pageimage fandom, BADVILLAIN/NOWZ/OURBIRTHDAY → éditeur admin). **Alias NOWZ↔NOWADAYS** dans `group-match.ts` (+1 test, 20 verts) : le groupe est stocké « NOWZ » mais ses MVs titrés « NOWADAYS » → sans alias les FUTURS MVs ne s'auto-attribuaient plus (dette d'ingestion R11 soldée ; les 4 MVs existants étaient déjà liés par group_id, pas de backfill).

2. **Premium neutralisé** (`chore/neutralize-premium`, commit cd88adc) : le tier `premium` était **inerte** (aucun Stripe, inatteignable) mais **visible** via le cap « 10 groupes suivis » présenté comme perk. Cap rendu **inconditionnel** (`SIDEBAR_MAX_FOLLOWS`, bonne UX pour tous), prop `tier` retirée de `SidebarLeft`/`PageRails` (→ booléen `signedIn` : le gate `tier != null` servait de **signal auth**, préservé), calcul/fetch `tier` mort supprimé des 6 pages (orphelins `createClient`/`user` nettoyés dans calendar+mvs). Socle DB `profiles.tier` **conservé** pour un futur round Stripe. **−53 lignes** de code mort. tsc+eslint+prettier+**next build** verts.

3. **Sécu DB — audit, aucun changement** : les advisors WARN sont **déjà triés/acceptés** (BACKLOG 2026-06-16). Vérifié par lecture des définitions : `group_follow_counts`/`profile_stats`/`consume_rate_limit` sont `SECURITY DEFINER` **par nécessité** (agrègent des **compteurs** à travers des tables sous RLS — `user_follows`/`event_ratings`/`mv_like`/`comments`/`rate_limit_hits` — sans renvoyer aucune ligne privée) et `anon`/`authenticated`-exécutables **par design** (pages publiques + rate-limit) ; `SECURITY INVOKER` casserait l'agrégation (RLS filtrerait aux lignes du caller), révoquer casserait les pages/le rate-limit. `citext` porte `profiles.username`. **Correction d'une croyance du BACKLOG** : `ALTER EXTENSION citext SET SCHEMA extensions` NE casse PAS la colonne (déplacement par OID). **Appliqué le 2026-07-15** (migration 0052, autorisé par Rudy) → advisor `extension_in_public` **soldé** ; vérifié en prod : `username` toujours citext + case-insensitive (`'REMILIO'`='remilio'='Remilio'). Restent seulement les advisors intentionnels (2 INFO RLS deny-all + 3 fonctions SECURITY DEFINER).

4. **Robustesse UX — audit, aucun changement** : l'audit surface suggérait `loading.tsx`/`error.tsx` sur les pages détail. Investigation : `loading.tsx` sur un segment dynamique **régresserait le fix soft-404** (audit 2026-07-10 — un boundary de loading force le streaming d'un shell HTTP 200 AVANT `notFound()` ; documenté dans `page-skeleton.tsx`) ; `error.tsx` par route serait **redondant** (le boundary global `app/error.tsx` garde déjà le `<header>` du root layout et scope l'erreur au contenu). Pages détail déjà robustes (empty states, `notFound`, boundary global). **Ne rien changer = la décision correcte** (Simplicity First).

5. **E2E — specs déjà correctes** : les 4 specs (`auth`/`feedback`/`search`/`smoke`) utilisent déjà `exact:true` sur les toggles Follow/Unfollow (piège `getByRole`=sous-chaîne documenté dans le code) + garde si creds absentes. **Rien à corriger.** Blocage = **actions Rudy** : compte test dédié (les creds actuelles = compte perso, risque de mutation) + `E2E_ENABLED=true` (**Variable**, pas Secret) + 4 secrets GitHub.

**Vérification** : tsc + eslint + prettier + next build verts ; 20 tests group-match verts ; **prod SQL** (0 groupe vide, 855/864 photos, is*solo/disbanded corrigés, 0 doublon) ; **navigateur** (NCT WISH/ADYA rendent membres + positions + anniversaires ; aespa/Karina OK) ; **CI verte par merge** (a40f7f7 premium, 682054d data). **Note dev** : Turbopack a servi une erreur de parse fantôme (cache SW PWA) contredite par `next build` vert — se fier à la build, pas au cache dev. **Actions Rudy** (2026-07-15) : ① **E2E — ACTIVÉ + VERT** : les variables E2E étaient scopées à l'environnement `Production` (invisibles dans le `if:` d'un job) + le ci.yml lisait `secrets.*`là où c'étaient des`vars`→ double fix (montée au niveau repo par Rudy +`fix/ci-e2e-vars`:`vars.NEXT*PUBLIC*\*`/`E2E_AUTH_EMAIL`, `secrets.E2E_AUTH_PASSWORD`). Run `78266ee`: job`e2e` **success** (smoke + search + feedback + golden path auth contre le vrai backend). Reste conseillé : compte test dédié (`E2E_AUTH_EMAIL`= compte perso ; le test ajoute un follow, bénin depuis`exact:true`). ② Sitemap→Search Console (plus tard). ③ VAPID Prod = confirmé fait. ④ soft launch (plus tard). ⑤ citext = fait (migration 0052).

## 2026-07-14 (R11) — Récolte de données post-activation (photos, MVs, membres)

**Le socle activé (R10.1), Rudy : « récupère les images de membres, leurs MV, les lineups quand c'est possible ». Récolte des trous que les crons ne ferment pas seuls, concentrée sur les 14 nouveaux groupes.** Pas de merge de code (hors `scripts/youtube-channels.json`) — l'essentiel est de la donnée en prod.

- **Constat (scrape_log)** : les crons GH tournent déjà depuis le secret — `music_shows` 14:50/14:56 (32 events, carrd primaire OK, 6/6 lineups), `youtube_backfill` 14:43 (14 MVs). Donc **music shows = déjà auto** (rien à relancer ; les unmatched ASCENDER/IDID/UDTT = rookies absents de la DB). Le `refresh_images` de 04:05 tournait AVANT la création des groupes → leurs membres restaient sans photo.
- **Photos membres** : `refresh-images-once --stale` (phase photos seule, `photo_source_key null`) → **88 photos résolues** (les ~66 nouveaux + résidus solistes), 3 misses. 2ᵉ passe après insertions membres : +5.
- **MVs des groupes label-channel** : cause = le cron backfille la chaîne _propre_ du groupe, mais leurs clips vivent sur la chaîne du **label** (classe R7-2, `discover-mv-channels`). Découverte → seed umbrella (`youtube-channels.json` + `seed-youtube-sources`, pattern HYBE-×12, attribution par **filtre titre** `matchesGroup` — pas de flag `is_shared`) → backfill pleine profondeur (`pageCache` partage JYP entre NEXZ+KickFlip → 2 units). **65 MVs insérés** sur 8 groupes : NEXZ 13 (JYP), YOUNITE 12 (BRANDNEW), n.SSign 11, POW 9 (GRID), KickFlip 8 (JYP), BADVILLAIN 5 (BPM), Nowadays 4 (NOWZ), Candy Shop 3 (Brave). Les chaînes propres confirment 0 MV (clips bien sur le label).
- **Bannières / images** : `refresh-images-once --photos=0` → **18 bannières YT 2560px** rafraîchies (nouveaux groupes à source YT). Spotify by-ID : 0 update (nouveaux groupes sans lien Spotify, gardent l'image fandom).
- **Membres manquants** : 3 groupes à 0 membre — parse infobox échoué pour raisons **structurelles** (BADVILLAIN : champ `current=` vide, membres en table ; ARrC : que des `former`, groupe **dissous** 2024–2026 ; Nowadays : page réelle = « NOWZ », pas « Nowadays »). Extraction fiabilisée : **classification person-vs-song par infobox** (le suffixe `(GROUPE)` capte aussi les pages de titres — Thriller/Hurricane/Ignition écartés). **12 membres insérés** (BADVILLAIN 7, NOWZ 5) via la forme `createFromPayload`, idempotent par (group_id, stage_name). 5 photos résolues ; 7 misses = classe connue « page fandom sans pageimage » (→ éditeur admin). ARrC laissé tel quel (dissous, pas de date précise à inventer).

**Vérification (prod SQL)** : 11 des 14 nouveaux groupes ont roster **complet + photos** (AHOF 9/9, NEXZ 7/7, UNIS 7/7, YOUNITE 7/7, KickFlip 6/6, CORTIS/PLAVE/RESCENE/POW 5/5, Candy Shop 4/4, n.SSign 7/7) ; les 14 ont des MVs sauf ARrC (dissous). **Résiduels documentés** : 7 membres BADVILLAIN/NOWZ sans pageimage (→ éditeur admin) ; ARrC dissous. **Sécurité** : aucun cron d'envoi (`send-digest`/`notify-comebacks`) déclenché, aucun E2E activé, `seed-roster` non touché.

**Suivi — renommage « Nowadays » → « NOWZ »** (demande Rudy) : effectué (name+slug+slugs membres). ⚠️ **Découverte en route** : la raison invoquée (débloquer les photos membres) était **moot** — les 3 pages fandom NOWZ n'ont pas de pageimage (même classe que BADVILLAIN, `refresh --stale` = 0 update après rename). Et le renommage a un **coût** : `matchesGroup` exige le nom du groupe dans le titre du MV ; or les MVs sont titrés « NOWADAYS(나우어데이즈) » → `matchesGroup("NOWADAYS…","NOWZ")=false` → **les FUTURS MVs sur @cube_nowz ne s'auto-attribueront plus** (les 4 en base sont saufs, liés par group_id). Gardé NOWZ (nom fandom-canonique + instruction explicite), caveat tracé au BACKLOG (alias `matchesGroup` NOWADAYS↔NOWZ, ou backfill manuel à chaque sortie). Leçon : **nom du groupe et matching MV sont couplés** — renommer un groupe dont les MVs portent un autre libellé casse l'ingestion future.

## 2026-07-14 (R10) — Socle scraping (groupes + crons) + pages membres + rails

**4 retours Rudy, priorité au socle d'automatisation — 5 merges** (`feat/r10-gh-crons`, `feat/r10-groups`, `feat/r10-member-pages`, `feat/r10-rails`) :

1. **Crons → GitHub Actions** (débloque le socle) : `vercel.json` avait **6 crons** ; Vercel Hobby plafonne leur nombre → 3 ne tournaient plus (music-shows/digest/notify silencieux depuis le 12/07, **0 music show futur**). `.github/workflows/crons.yml` (7 schedules UTC dont music-shows 2×/jour + `workflow_dispatch`) `curl` chaque endpoint avec `Authorization: Bearer CRON_SECRET`. `vercel.json` vidé (source unique, évite le double-run YT). Un run raté/sauté est désormais VISIBLE. **⚠️ Action Rudy** : ajouter le secret repo `CRON_SECRET`.
2. **Groupes manquants (RESCENE…)** : cause racine — la découverte auto était **forward-only** (ne scannait que `Category:{annéeCourante}_debuts`) → RESCENE (2024)/PLAVE (2023)/UNIS·NEXZ jamais atteints ; et le gate laissait passer tout nugu d'une major (aucun signal de popularité → biais 2026). Fix `ingest.ts` : **backfill 2023-2025** (scan 796 pages vs ~100) + gate = date concrète ET **audience réelle** (subs YT ≥10k OU fans Deezer ≥5k, helper `deezerFans`). + `ingestNamedGroups()`/`scripts/roster/add-named-groups.ts` (ajout ciblé par nom → dossier complet `createFromPayload`). Prod : **14 groupes créés** avec dossier complet (RESCENE/PLAVE/UNIS/NEXZ + BADVILLAIN/KickFlip/CORTIS/Candy Shop/POW/Nowadays/YOUNITE/n.SSign/ARrC/AHOF), MVs au prochain scrape. 2 agences corrompues nettoyées (KISEO, QQQ — `field()` inline).
3. **Pages membres vides + hors recherche** (reco : enrichir + indexer, pas revert) : **9 membres** avaient des MVs solo (`mv_kind='member'`) **stockés mais jamais affichés** → `getMemberMvs` + section « Solo releases ». Fullness : section « groupmates ». **Recherche** : `searchMembers()` + segment/panneau « Artists » sur `/search` + membres dans le dropdown header. « Karina », « Hanni »… enfin trouvables (le sitemap indexait déjà les 677 pages → incohérence interne). Vérifié navigateur (Karina cherchable + « aespa members » ; Heejin « Solo releases » + « ARTMS members »).
4. **Rails latéraux** : `<PageRails>` (shell 3 colonnes réutilisable) appliqué aux pages groupe + membre — `SidebarLeft` (My groups, si connecté) + contenu + `SidebarRight` (recent comebacks + discussions). **Desktop-only** (`hidden lg:block`) → mobile garde la page seule, **hero full-bleed préservé** (vérifié : desktop rail à droite, mobile 0→375 edge-to-edge).

**Vérifications** : tsc + 568 tests verts par lot ; CI verte ; **prod SQL** (14 groupes dossiers complets, agences nettoyées) ; **navigateur** (recherche membres, pages enrichies, rails desktop/mobile). **Différé** : parsing carrd music-show (numéros d'épisode Music Bank/Inkigayo/The Show — moot tant que le cron GH ne tourne pas → backlog) ; rails sur le MV individuel (player + comments realtime) ; me:I (titre fandom différent). **Action Rudy** : secret `CRON_SECRET` (sinon les crons GH renvoient 401).

## 2026-07-14 (R9) — Reste-à-faire : photos solistes, In memoriam, éditeurs admin

**État des lieux du reste-à-faire (3 explorations) + 2 décisions Rudy (In memoriam OUI, Stripe reporté) — 3 merges** (`fix/r9-soloist-photos`, `feat/r9-in-memoriam`, `feat/r9-admin`) :

1. **Photos des 12 solistes datés** (suite R8.1) : le nom nu tombait sur une désambiguïsation OU redirigeait vers un homonyme (Jisoo→Jisu, Soojin→Sujin). Ajout de candidats **désambiguïsés DIRECTS** (parent via la row membre en groupe non-solo : `Jisoo (BLACKPINK)`, `Taemin (SHINee)`) tentés AVANT le nom nu, + `(singer)` en title-case mot-à-mot (`Yena (singer)` alors que la DB stocke « YENA » — classe casse), + `SOLO_PARENT_FALLBACK` pour les solistes dont le groupe a quitté le roster (Taeyeon/SNSD). **12 → 1** (reste Paul Kim, aucun pageimage fandom → manuel). A.C.E + Highlight : pas de `{{Instagram}}` en infobox → saisie manuelle (éditeur admin). 2 imprécisions BACKLOG corrigées (badge tier non rendu ; trigger autorise déjà le service_role).
2. **In memoriam** (décision Rudy) : Jonghyun (SHINee) et Moonbin (ASTRO) étaient **absents** de la base. Migration 0049 (`member_status += 'deceased'`, dédiée — ADD VALUE inutilisable dans sa txn) + 0050 (insertion), photos sourcées par le pipeline fandom. Rendu **« In memoriam », jamais « Former »** : STATUS_LABEL, member-card (label + **pas grisé**), `getCareerPath`, et **section « In memoriam » DÉDIÉE** sur la page groupe (entre Members et Former ; le compteur « Members » reste sur les actifs). Vérifié navigateur (SHINee : section In memoriam, Jonghyun opacity 1, Members — 4 intact).
3. **Éditeurs admin ciblés** (décision Rudy : Studio + in-app) : `requireAdmin()` extrait (était dupliqué), `selfHostImage()` partagé. **Hub `/admin`** (grille gatée ; le bloc profil pointe dessus). **`/admin/images`** : éditeur photo membre par URL (aperçu + self-host ; `photo_source_key='admin'` → le cron ne l'écrase plus, garde ajoutée). **`/admin/events`** : corriger un titre MV (`updateEventTitle`) + **masquer un faux event** (`setEventHidden`) — migration 0051 `events.hidden` + filtre `.eq('hidden', false)` sur les requêtes display (calendrier, upcoming, grilles MV, comebacks, trending) ET recherche (« masqué » ≠ « cancelled »). Effet levier : Rudy fait désormais lui-même les saisies manuelles (IG A.C.E/Highlight, Weverse).

**Vérifications** : tsc + 568 tests verts par lot ; CI verte (Lots 1-2 `success`, Lot 3 en cours) ; **prod SQL** (12→1 stale, Jonghyun/Moonbin `deceased` + photo) ; **navigateur** (In memoriam SHINee, `/admin` gaté → login, filtre hidden non-breaking aespa 32 MVs). **Différé** (dépendances externes) : Stripe (compte Rudy + perks), KARD `disbanded_on` (28/07), The Show ep 394 (board SBS muet), ères BEAST→Highlight + solos membres (feature scraper ~20-30 MVs), ops Rudy (secrets E2E, Search Console).

## 2026-07-14 (R8.1) — Reprises : photos (racine + audit), réseaux Lisa (source + scan), modals, recherche

**5 retours Rudy — dont 3 récidives de classe (« corrige à la source, scanne toute l'app »). 4 merges** (`fix/r81-member-photos`, `fix/r81-soloist-socials`, `perf/r81-modals`, `perf/r81-search`) :

1. **Photos datées (Kim Chaewon, ARTMS) — corrigé à la RACINE + audit de classe.** L'hypothèse « tiret » était fausse (réfutée live). Vraies causes dans `refreshMemberPhotos` : (a) qualificateur construit depuis la casse DB `(Le Sserafim)` alors que le wiki exige `(LE SSERAFIM)` (MediaWiki sensible à la casse après la 1re lettre) ; (b) `titleCase` détruit le camelCase `HeeJin`/`HaSeul` (LOONA/ARTMS) ; (c) repli real_name neutralisé si `real_name==stage_name`. **Faille de classe** : un miss conservait la photo stale → split d'ère permanent. Fix : variante upper du qualificateur + **repli `generator=search`** (garde de catégorie conservée) + option `staleOnly` + `scripts/audit-member-photos.ts` (groupes à sourcing mixte). Passe `--stale` : **153 re-sourcés, 14 miss. 109 stale → 12, 27 groupes mixtes → 0.** LE SSERAFIM 5/5 même ère (Iconic By Mistake, Kim Chaewon incluse), ARTMS 5/5. Restent 12 **solistes** (pages désambiguïsées, homonymes — le repli les exclut pour ne pas rejouer Lisa/LiSA).
2. **Réseaux de Lisa = LiSA japonaise — corrigé + source blindée + classe scannée.** `seed-artist-links` cherchait MusicBrainz avec `limit=5` : pour « Lisa » le top-5 = LiSA JP (score 100), la vraie Lisa BLACKPINK (KR, 83) rang ~17 → bloc social entier = la japonaise. Migration 0048 (valeurs BLACKPINK vérifiées, `lalalalisa_m`…). Source : `limit 5→25` + **garde `country=KR`** (plus de fallback homonyme non-KR). `scripts/scan-soloist-socials.ts` sur les 33 solistes (infobox fandom désambiguïsée via la row membre du parent) : **8 « mismatches » mais SEULE Lisa est un vrai faux** ; les 7 autres (iu `dlwlrma`, jennie `jennierubyjane`, sunmi `miyayeah`, taemin `taeminbpm`…) = comptes perso officiels stockés vs comptes fan/agence/anciens sur fandom → **NON touchés** (les écraser aurait introduit des erreurs — vérifié un par un).
3. **Modals lentes (feedback, bias, avatar) — cause partagée.** `dialog.tsx` empilait un `backdrop-blur-sm` plein écran par-dessus 2 autres `backdrop-filter` (header + bottom-bar) + démontage différé Base UI. Fix : blur retiré (voile opaque conservé) + `duration-150`. Bias picker : `getAllMembers` (675 rows) en `unstable_cache` 1h. Avatar cropper : `react-easy-crop` en import dynamique + modale ouverte immédiatement (spinner) au lieu d'attendre le downscale canvas. **Vérifié navigateur** : `backdrop-filter: none`, animation 0,15 s.
4. **Recherche « aespa » 3-4 s** — la DB répond en 42 ms ; les 3-4 s = cold start du lambda Node. Segment **groupes 100 % client** (`allGroupsForClient` cachée + `/api/search/groups`, ~150 groupes servis une fois, filtrés localement) → « aespa » instantané. `/api/search/quick` réduit aux MVs (`withRatings:false`, plus de round-trip ratings). **Bug attrapé en vérif navigateur** (invisible à tsc + 568 tests) : `getGroupSubscriberCounts` lit les cookies → interdit dans `unstable_cache` → refait en client anon.

**Vérifications** : tsc + 568 tests verts par lot ; CI verte (Lots 1-3 `success`, Lot 4 en cours) ; **prod SQL** (LE SSERAFIM/ARTMS 5/5 fandom, Lisa `lalalalisa_m`) ; **navigateur** (recherche aespa client+serveur, modal sans blur/anim 150 ms, 0 erreur console). Leçon (re)confirmée : la vérif navigateur attrape ce que tsc+tests ne voient pas (crash cookies-in-cache) ; et une seule source (fandom) n'est PAS vérité terrain (comptes fan/agence).

## 2026-07-14 (R8) — Round 8 : bugs data (Lisa/ARTMS/anniversaires), réseaux membres, perf mobile, zoom input, logo

**11 retours Rudy + 3 décisions produit — 5 merges (`feat/r8-data-fixes`, `feat/r8-socials`, `feat/r8-mobile-pwa`, `chore favicon`, `perf/r8-mobile`)** :

1. **Lisa = LiSA japonaise (bug de lien seedé, pas de fetch)** : `groups.links.spotify` du slug `lisa` pointait `0blbVefuxOGltDBa00dspv` = **LiSA** (chanteuse Demon Slayer). La garde de nom `spotifyNameMatches` NE PEUT PAS l'attraper (les deux se normalisent en « lisa »). Corrigé vers le vrai ID BLACKPINK (`5L1lO4eRHmJ7a0Q6csE5cT`), image re-fetchée. Balayage phase-1 des homonymes = 0 autre mismatch.
2. **Faux MVs ARTMS (classe vlog)** : 3 rows `type='mv'` étaient des vlogs (« MV 속 Club Icarus… EN JP CN ») passés car « MV » dans le titre. `is-official-mv.ts` durci de **7 règles blacklist ciblées** (content-tag « EN JP CN », « MV shoot », « Let's Play », « MV time », vlog maquillage 메이크업, « funniest », jalons de vues 돌파/달성/공약). **Pas de règle emoji** (elle cassait ROSÉ « F1® » et TXT « LO$ER=LO♡ER » — ® et ♡ sont Extended_Pictographic). Balayage prod : **21 faux MVs purgés** (ARTMS ×3 + tripleS, MCND Let's Play, TRI.BE jalons…), 0 faux positif. 8 titres réels ajoutés en tests de régression.
3. **Anniversaires en double (soliste = membre)** : Hwasa/MAMAMOO, Lisa, Solar… ont **2 rows membre** (groupe + solo `is_solo`) même date → 2 anniversaires. `dedupePersons()` dans `anniversaries.ts` déduplique par `normalize(stage_name)|MM-DD`, garde la row du groupe non-solo. Vérifié : Hwasa → 1 anniversaire. `is_solo` ajouté aux selects (+ route iCal).
4. **Réseaux mal affichés (ZB1 « sans Instagram »)** : ZB1 **avait** son IG en base — c'est l'affichage : `StatsStrip` → `<LinksBar compact>` plafonnait à 6 icônes streaming-first → réseaux coupés. Ajout `COMPACT_PRIORITY` (spotify, IG, YouTube, Weverse, TikTok, Twitter…), cap 6→8. **18 groupes** manquaient vraiment l'IG → backfill fandom en a récupéré 9.
5. **Réseaux des membres (feature)** : migration `members.links jsonb` (0047), rendu via `LinksBar compact` sur la page artiste, **member cards re-navigables** (`<Link>`), Weverse ajouté aux ENTRIES (icône SVG custom, `SiWeverse` absent du pack). Backfill Instagram par page membre fandom : **314 membres** dotés. Weverse = manuel plus tard (décision : aucune source structurée, 0/150 groupes).
6. **Photos LE SSERAFIM** : candidats de titre `real_name` ajoutés à `refresh.ts` (Sakura → « Miyawaki Sakura »). Sakura résolue ; Kim Chaewon reste (page « Kim Chae-won » à tiret) → photo actuelle conservée.
7. **Zoom recherche mobile (iOS)** : inputs < 16px zooment au focus. Champs recherche (14/12px) + auth/account + feedback → `text-base md:text-sm` (16px mobile). **Pas** de `maximum-scale` (a11y WCAG 1.4.4).
8. **Logo incohérent desktop/mobile** : 3 artworks « K » divergents. `generate-icons.mjs` alignée sur `icon.svg` (gradient periwinkle→teal = `--primary`), PNG PWA/apple/badge régénérés, `favicon.ico` périmé (22 mai) retiré → Next retombe sur `icon.svg`.
9. **Perf mobile** : le changement de mois refetchait les ~150 groupes NON cachés (nav RSC) → `getGroupsCached`. La recherche tapait Supabase 3× par frappe pour la liste groupes → `unstable_cache` (anon, 1h, tag `groups`). Hero home : `unoptimized` retiré (i.ytimg.com whitelisté) → webp redimensionné + `priority` (LCP). Nav month full-client reportée (backlog, gain marginal une fois les groupes cachés).

**Décisions produit (AskUserQuestion)** : ① **Monétisation** = abonnement **2,99€ à avantages, zéro pub** (Stripe, round dédié). ② **Admin** = **Supabase Studio** (CRUD brut, dispo maintenant) + éditeurs in-app ciblés (round dédié — surface privilégiée à ne pas bâcler). ③ **Weverse membres** = manuel plus tard.

**Vérifications** : 568 tests + tsc verts à chaque lot ; CI verte (A/B+C/E+F/favicon `success`) ; **prod SQL** : Lisa bon ID + image fraîche, ZB1 IG visible, Hwasa 2 rows (dédup query-time), 314 membres avec réseaux, ARTMS vlogs purgés. **Reportés (round dédié)** : Lot G éditeurs admin in-app, Lot H abonnement Stripe.

## 2026-07-13 (soir, R7) — Round 7 : MVs sur chaîne d'agence (VAYONN), carte MV revert, fil commentaires, fix trending

**3 retours Rudy + 1 bug latent trouvé — 3 commits mergés (`feat/r7-polish`) + data** :

1. **MVs sur la chaîne de l'AGENCE (classe systémique)** : VAYONN avait 0 MV car ses clips sont sur la chaîne iNKODE, pas sa chaîne perso (seedée au debut). Découverte (discover-mv-channels.ts sur 33 groupes fins) → schéma confirmé : les groupes debut sont créés avec leur seule chaîne perso alors que les labels hébergent les MVs. **7 chaînes agence seedées** (title-match = 0 sur-attribution, comme HYBE/SMTOWN) : VAYONN+KEYVITUP→iNKODE (UCTItOHr70Tq_GAOACSGawPw), ChaDongHyeop→woolliment, dodree→JYP, LNGSHOT→MORE VISION, PJX→Charon, UNCHILD→High Up. **+18 MVs** (VAYONN 0→2, KEYVITUP 0→3, LNGSHOT 0→8…), total **2 297, 0 sur-attribution vérifiée**. Cas particuliers documentés (BACKLOG) : AEN pré-debut (0 MV normal), CHASER (pas de chaîne fiable, nom trop générique), SUCTION (1theK-only, playlist > cap API 20k), MiiWAN (idole virtuelle).
2. **Carte MV drops** : le format « JUN 14 '26 » du R6 rejeté ET il tronquait toujours le nom de groupe. Retour au **mois-année** (« Jun 2026 », KST, sans jour ni apostrophe) sur une ligne qui **passe à la ligne** au lieu de tronquer (line-clamp-2, plus de truncate) — vérifié browser : « DAILY:DIRECTION · Jul 2026 » garde nom + date entiers. Même format Top Rated.
3. **Fil commentaires (3e itération, capture Reddit)** : le `[−]` à côté de chaque avatar retiré — le **trait vertical cliquable** (aligné sous l'avatar parent, x=10px vérifié) gère le repli. **Halo de fond au survol supprimé** (zone cliquable 16px transparente, le fil s'éclaire subtilement via group-hover). Replié : chevron discret au lieu de « [+] ». Vérifié browser (clic → repli OK, alignement avatar/trait = 10px des deux côtés).
4. **Bug latent trouvé** (le build R7 l'a révélé via un test flaky) : `trendingReason` ne passait pas le `now` reçu à `formatDDay` → le label D-day retombait sur l'heure réelle et affichait « D+1 » sur un event FUTUR quand l'horloge serveur passait minuit KST. now threadé.

**Vérifications** : 556 tests + build verts ; browser (carte MV wrap, fil commentaires repli + alignement) ; SQL (0 sur-attribution, VAYONN=2, LNGSHOT=8). **Prévention (BACKLOG)** : la découverte de chaîne agence devrait être périodique pour les catalogues fins/debuts — pour l'instant fait manuellement quand signalé.

## 2026-07-13 (soir) — Round 6 : photos cohérentes par ère, 168 titres réparés, dates nettes, clustering calendrier

**6 retours Rudy — 4 commits mergés (`feat/r6-polish`)** :

1. **Photos membres — 3 causes empilées derrière « Ningning en retard »** : ① la réponse MediaWiki est PAGINÉE dès que categories/pageimages débordent (sans suivre `continue` + `pilimit=max`, des pages arrivent SANS image — Ningning tombait après la coupure) ; ② le qualificatif « (groupe) » n'existe sur fandom qu'en cas de collision de noms → candidat nom NU (accepté seulement si les catégories de la page confirment le groupe — une rookie sans page ne peut pas hériter d'une homonyme) ; ③ romanisations divergentes (« Ahn Yujin » vs page « An Yujin ») → candidat « dernier mot (groupe) » via les redirections. **+259 photos d'ère courante au total (523/620 sourcées fandom)** ; aespa homogène (Kiss N Tell ×4), IVE homogène (Lucid Dream ×6).
2. **Titres — balayage de classe** : le « - Friday Night » signalé n'était que le sommet — script de balayage sur les **2 279 titres MV prod → 168 mal rendus**, 6 classes corrigées (tiret orphelin EPEX, quotes mixtes ‘…' NAVILLERA, doubles courbes “…” JYP/ITZY, ’ ouvrante THE BOYZ, tags [MV]/(MV) + coréen d'abord + `_` sans espaces Starship/WM, chanson entre crochets DSP/KARD). **Re-balayage final : 0/2 279.** 7 tests de régression. Leçon : l'outil de balayage (rejouer le renderer sur TOUTE la donnée prod) attrape en 30 s ce que des retours au compte-goutte mettraient des semaines à couvrir.
3. **Top Rated** : date de sortie (« JUN 14 '26 ») à la place du nombre de ratings. **Carte MV** : nom de groupe truncate à gauche, date complète `shrink-0` à droite — DAILY:DIRECTION ne tronque plus jamais la date (helper `shortDateYear`).
4. **Calendrier** : `clusterByGroup` — chronologie conservée mais deux events du même groupe le même jour se suivent (ancrage au premier). 2 tests.
5. **Fil commentaires** : ligne/coudes en `muted-foreground/35` (1px net dans les deux thèmes — « trop épais, trop peu visible » venait du contraste, pas de l'épaisseur), bande de repli quasi invisible au hover.

**Vérifications** : 556 tests + build verts ; SQL prod (aespa/IVE homogènes, photo_source_key) ; balayage titres 0 défaut.

## 2026-07-13 (après-midi) — Round 5 : accents Unicode, stages SBS, nommage court, UI vivante, crons Paris

**10 retours Rudy — 5 commits mergés (`feat/r5-polish`)** :

1. **Pliage d'accents** (`fix/matching`) : l'ère solo 2024 ENTIÈRE de Rosé (APT., number one girl, toxic till the end) était invisible — sa chaîne titre avec un é DÉCOMPOSÉ (e + U+0301, style macOS) que `normalize()` strippait d'un côté mais pas de l'autre. NFD + strip \p{M} + NFC des deux côtés (hangul inchangé, prouvé par test). **Re-backfill : +53 MVs (2 225 → 2 278), 0 sur-attribution.** Enquête menée en rejouant les gates sur le titre BRUT de l'API (les 3 gates passaient sur le titre retapé à la main — le bug n'était visible qu'aux codepoints).
2. **Stages Inkigayo** (`fix/stage-links`) : les 3 stages du 12/07 existaient sur @sbskpop mais SBS a changé son format de titre (« Song - Group | SBS 260712 방송 », sans « Inkigayo ») → marqueur étendu (+ The Show, même famille SBS), les 3 liés et vérifiés par oembed. Music Bank s'était auto-réparé (les stages remontent parfois à J+1/J+2 — la fenêtre 10 j du cron les rattrape).
3. **Nommage court unifié** : `displayEventTitle` délègue à `displaySongTitle` pour type=mv → Top Rated, bandeaux calendrier, hero, digest, iCal affichent le nom de la chanson seul. Ticker : « AESPA · RICH MAN D-11 » au lieu de « comeback » générique, et séquence répétée avec séparateur ◆ à chaque couture (plus de reset visible).
4. **UI vivante** : fil de commentaires v2 (tronc sous le [−] qui S'ARRÊTE au coude arrondi du dernier item, bande de repli cliquable — capture Reddit de Rudy) ; tri Top/New des commentaires et pills All/Following + new/top de /mvs passés en **100 % client** (plus de navigation ?sort=/?feed= qui re-rendait la page) ; lien Calendar au niveau du header Upcoming (groupe + artiste) ; slots « Lineup TBA » avec l'avatar de la chaîne officielle du diffuseur ; **heure locale en avant partout** (queue-row, next-drop — event-card l'était), KST en référence.
5. **Crons retunés** (référence Paris, table complète SCRAPING §Cron) : scan YouTube 03:00→10:00 UTC (19h KST, 1 h après le créneau de sortie 18h KST + après le reset de quota), digest 10:00→07:45 Paris, rappel comeback 11:00→10:30 Paris (~30 min avant les sorties). Music-shows/comebacks/images inchangés (déjà optimaux).
6. **Photos membres** : 2 sous-classes de misses corrigées — casse mi-mot (« NingNing » ≠ page « Ningning », MediaWiki sensible à la casse après la 1re lettre → variante Title-case demandée en plus) et solistes (« Jennie (Jennie) » n'existe pas → titre nu). **+93 photos d'ère courante (265/534)** ; le reste = pages hors convention, la rotation quotidienne continue.

**Vérifications** : 547 tests + build verts avant merge ; stages Inkigayo contrôlés par oembed ; APT./Rosé revérifiés en SQL ; CI #283. **Leçon** : pour un rejet silencieux de scraper, rejouer les gates sur la donnée BRUTE de l'API, jamais sur une copie retapée.

## 2026-07-13 — Round 4 : catalogues COMPLETS (+1 155 MVs), images à la source, rosters audités, debuts automatiques

**12 retours Rudy + consigne méta** (« une erreur repérée = une classe à chercher partout, corriger à la source ») — 6 investigations parallèles puis 5 merges :

1. **Catalogues MV — la vraie cause** (`feat/r4-data-core`) : PAS la profondeur de HYBE (voir correction ci-dessous) — la pagination s'arrêtait au défaut `max-pages=12` (~600 vidéos/chaîne) et le « run profond » du 12/07 n'a couvert que les 14 nouvelles chaînes (`--slugs`). Fix backfill : `--max-pages=0` (illimité), `--budget` (un 403 quota mi-run tronquait en silence), cache de playlists partagées (HYBE ×12 sources, SMTOWN ×10 : −40 % d'units), trace scrape_log `youtube_backfill`. **Run complet : +1 155 MVs (1 070 → 2 225), 3 720 units, 0 sur-attribution** — BTS 3→63, SEVENTEEN 5→60, TWICE 5→42, ITZY 3→27, LE SSERAFIM 4→21, WEi 3→16 ; 31 groupes fins → 3 restes légitimes (Soojin 3 clips réels, TRI.BE chaîne introuvable, FIFTY FIFTY catalogue court). `SCRAPING.md §3.19`.
2. **Images à la source** (`feat/r4-data-core`) : l'image de WEi était **« Weird Al » Yankovic** (search Spotify par nom → `items[0]` sans garde) et le cron hebdo re-corrompait chaque lundi ; TXT pointait un faux artiste « T.X.T. » (lien mal seedé) + une pochette fan-art. Pipeline réécrit (`src/lib/images/refresh.ts`, cron **quotidien**) : ① `image_url` ← Spotify **par ID** (`links.spotify`) + garde de nom (mismatch → log, zéro écriture) ; ② `banner_yt_url` (colonne dédiée, migration 0042) ← bannière de la chaîne YouTube **exclusive** au groupe (`brandingSettings` + `=w2560`, 2560×1440, mise à jour par les labels à chaque ère) — **100/112 groupes servis**, fini le hqdefault 480px étiré ; ③ photos membres ← **kpop.fandom API** (photos d'ère courante, clé de changement `cb=`, self-host, rotation ~100/jour) — **172 passées à l'ère courante** (Karina = concept photo du 02/07). Chaîne bannière unifiée `groupBannerSrc()` sur groupe/artiste (drops n'affiche plus de bannières). Deezer + TheAudioDB supprimés du cron (même classe d'erreur par-nom + fanarts 2018-2021).
3. **Rosters audités** (`feat/r4-data-core`, migrations 0043-0044) : la classe « Garam active » = **32 membres partis encore actifs** (20 groupes, chacun vérifié Wikipedia le 12/07 : Jae/DAY6, 4 fromis_9, 4 ZEROBASEONE mars 2026, 6 Secret Number, Seunghan/RIIZE…), doublon FTISLAND fusionné (Jonghoon/Jonghun = même personne), **`groups.disbanded_on`** (CIX 2026-04-29, Loossemble 2024-11-29) + badge héros, section Former remontée sous Members, **13 membres actuels manquants ajoutés** (fiches vérifiées multi-sources : KARD BM/J.Seph, N.Flying Dongsung, FIFTY FIFTY relaunch ×4, Secret Number lineup 2025 ×4, AKMU Chanhyuk) + Keena renommée légalement (Song Yuni). Cause racine : rosters seedés à T, jamais re-validés — 7 départs sont postérieurs au seed.
4. **UI** (`feat/r4-ui-polish` + `feat/r4-drops-desk`) : Contribute fusionné dans le widget Feedback (3e catégorie **Data**, texte libre, migration 0045 ; formulaires structurés supprimés, /admin/suggestions conservé pour drainer) ; fil de commentaires **léger** (1px couleur border + coude arrondi Reddit vers chaque réponse + `[−]`, hit area élargie) ; bloc Settings /u supprimé (ThemeToggle du header rendu visible en mobile — il était le seul accès mobile au thème) ; **Drops « MV Desk »** : hero du dernier drop (maxres + repli hq), Top rated remonté, grille avec filtre All|Following — les rails par groupe (source d'images divergente + visages coupés en bande 64px) supprimés.
5. **Music shows durcis** (`feat/r4-ui-polish`) : verdict d'enquête — les sources n'étaient PAS en panne (pas de show le lundi 13/07 ; Inkigayo 12/07 ingéré à J-1). Vrais trous corrigés : fallback broadcaster déclenché aussi sur **lineup maigre** (<3 artistes, remplacement même show/jour), **solos de membres mappés** (« KIHYUN (MONSTA X) » via parens, « YEONJUN » via stage_name actif sans homonyme → TXT), **alerte J-1** (show à <36 h sans lineup ni row → scrape_log `partial` + `stale_alerts` — le signal qui manquait quand Inkigayo est resté « matched:0 » 4 jours en juillet). ⚠️ À surveiller : le board SBS The Show (fallback) n'a plus posté depuis nov. 2025, relance « SBS LiFE THE SHOW » le 14/07.
6. **Debuts automatiques** (`feat/r4-debut-discovery`, migration 0046) : étage 3 du cron scrape-comebacks — diff quotidien de `Category:{YYYY}_debuts` (kpop.fandom API, idempotence par pageid), parse d'infobox (nom/date/label/membres/SNS/image), **gate d'auto-création** (date concrète ET notabilité : liste Wikipedia OU chaîne YT vérifiée `forHandle` ≥10k subs OU label connu), le reste en revue `/admin/debuts`. Création complète : groupe (image fandom self-hostée, bucket group-photos) + lineup + **source youtube_api vérifiée** (les crons existants font le reste : MVs, releases kpopofficial, images) + event debut ; pages pré-debut = badge + noindex (cohérent page-pruning). **Premier run : 5 groupes créés et vérifiés** (AEN — debut 05/08 Starship, ALPHA DRIVE ONE 754k subs, AmbiO, AND2BLE, B:DAWN), 7 en revue, 0 erreur ; drain du stock (133 pages) en cours.

**Vérifications** : 544 tests + build verts avant chaque merge ; CI GitHub verte (#278-280, #281 en cours) ; SQL prod (0 sur-attribution, 45 formers, 2 disbanded) ; SSR /mvs (hero + grille). **Correction d'hier** : la limite « BTS trop profond dans HYBE LABELS » du 12/07 était FAUSSE — le catalogue HYBE complet = 68 pages, entièrement paginable (vérifié par pagination réelle jusqu'à 2008). **Décisions** : membres décédés (Jonghyun, Moonbin) non modélisés pour l'instant (proposition enum `deceased` + « In memoriam » au BACKLOG) ; KARD : dissolution annoncée le 06/07 (dernier album 28/07) — `disbanded_on` à poser quand effective ; mapping des titres fandom à améliorer (362/534 photos membres non résolues au premier passage — la rotation retente).

## 2026-07-12 — Round 3 : 18 retours Rudy — bugs, calendrier client, pages revues, catalogues profonds

**11 branches/commits mergés** (plan approuvé, lots A→N) :

1. **Doublons time-shift** (`fix/music-show-timeshift`) : le carrd a révisé l'heure du Music Core 954 (15:15→15:20 KST) → 2 rows/groupe. Idempotence + réconciliation + fusion d'affichage passées au **jour KST** (`kstDayBounds`, self-heal avec compteur `updated`), purge one-shot. `SCRAPING.md §3.18`.
2. **Like MV réparé** (`fix/mv-like`) : l'action ne revalidait aucun chemin → cache périmé → ré-insert → 23505 → error boundary. `revalidatePath` + insert idempotent + toast. Reproduit et vérifié au compte e2e.
3. **Quick-wins UI** (`feat/r3-ui-quickwins`, 5 commits) : vignettes MV sans chip « Rate » ni bordure dashed ; Top Rated avec avatar de groupe et sans tiret ; cœur Trending en variante `subtle` ; profil (stats sans redondance ult/bias, ring avatar recentré 64/64, Settings fusionnés) ; recherche normalisée (« idle » → i-dle) ; « Single - Crow » → « Crow » (extraction après le dernier en-dash, 7 surfaces, tests sur variantes réelles).
4. **Pages artiste/groupe** (`feat/r3-artist-pages`) : ordre Members > Upcoming > MVs, grille MV complète 2/3/4 col (fin du rail + « See more »), Contribute au header du panneau, âge des membres à la place du « — », noms en line-clamp-2, bannières solo alignées (Jennie servait un fanart 2018).
5. **Page MV** (`feat/r3-mv-page`) : étoiles retirées, ShareButton supprimé partout, avatar groupe au header + « More from {group} ».
6. **Commentaires repliés** (`feat/r3-comments-collapsed`) : racine + meilleure réponse, le reste sur « Show N replies ».
7. **Calendrier 100 % client** (`feat/r3-calendar-client`) : CalendarFilterProvider — le mois entier chargé une fois, groupes/types filtrés en mémoire (bascule instantanée), URL réduite à `?month` (+ deep-link `?group` conservé), doublon de scope supprimé. Golden path E2E mis à jour (chips = boutons aria-pressed).
8. **Notifications** (`feat/r3-notifications`) : badge Android monochrome dédié, `tag`+`renotify` (digest remplace digest, rappels d'un comeback se remplacent), titre quotidien « Today in k-pop: N events », body en « · ».
9. **Data** (`feat/r3-data-catalogs` + exécutions) : photos solistes ← image Spotify (31, re-self-hostées) — kprofiles est lui-même figé (aespa = photos 2020 vérifiées sur la page live), donc pas de re-scrape membres de groupes ; **14 chaînes labels/officielles découvertes par recherche de MVs réels** (BIGBANG, cube_ptg, FNC, Stone Music, Official fromis_9, BRANDNEW, BLACKPINK, izna 2M…) → backfill profond **+121 MVs (949 → 1 070, 0 sur-attribution)** : FTISLAND 3→29, G-Dragon 3→15, fromis_9 2→9, Dreamcatcher 2→9.
10. **Hotfix build** (30157ad) : le script discover inférait `never[]` → `next build` rouge sur le merge R3-B (run #274), réparé en 10 min (#275 vert). Leçon : build complet avant merge d'un lot qui ajoute un script.

**Vérifications** : 544 tests unitaires + 27/28 E2E CI-mode verts ; prod re-testée (calendrier client actif, « Everyone » disparu, bannière Jennie = thumbnail dernier MV, Share absent, fromis_9 = 9 MVs). **Limites documentées** : BTS reste à 3 MVs (~~catalogue trop profond dans HYBE LABELS~~ — **corrigé le 13/07 : c'était faux**, la vraie cause était `max-pages=12` par défaut, cf. entrée 2026-07-13) ; TRI.BE introuvable par recherche ; classiques 1theK partiels. ⚠️ Le job e2e GitHub est toujours « skipped » malgré l'action de Rudy — vérifier que `E2E_ENABLED=true` est bien une **Variable** (pas un Secret).

## 2026-07-11 (après-midi) — Round 2 : commentaires Reddit, Top Rated périodes, Trending, hero frais, scrapers fiabilisés

**6 demandes Rudy, 6 branches mergées** (investigations multi-agents + diagnostics SQL prod d'abord) :

1. **`fix/music-show-accuracy`** — l'épisode M Countdown EP.936 (09/07) a révélé 3 défauts : stage-link = interview (« '컴백 인터뷰' … » scorait +3 → malus -5 sur interview/behind/making/fancam…), Hearts2Hearts manquant (typo carrd « Heart2Hearts » → fuzzy matching 1 édition sur clés ≥ 8 chars), 5 rows fantômes Music Bank 10/07 (lineup révisé jamais réconcilié → le cron réconcilie désormais les épisodes futurs). Data corrigée et **vérifiée par oembed** : i-dle → vrai stage « Crow », H2H EP.936 créé → « Lemon Tang ». Cf. `SCRAPING.md §3.16`.
2. **`fix/mv-derivative-title-only`** — le MV « Lemon Tang » (SMTOWN) était silencieusement rejeté : la piste 05 de l'album s'appelle « Secret Recipe » et `\brecipe\b` matchait la tracklist en DESCRIPTION. Gate dérivés → titre seul ; re-backfill global des 159 sources lancé. izna avait 0 MV (source seedée le 17/06 > sortie METRONOME 08/06, backfill jamais lancé) → comblé. Cf. `§3.17`.
3. **`fix/group-hero-freshness`** — la page groupe était la seule surface à servir `image_landscape` (fanart TheAudioDB 2021, jamais rafraîchi — le « aespa daté » de Rudy) : le hero prend désormais le thumbnail du dernier MV `main` (hqdefault, toujours servie) avant le landscape. 52 groupes concernés.
4. **`feat/trending-signal`** — Trending /groups : score du moment (imminence event 45 j ×3 + récence sortie 30 j ×2, follows en départage), sous-titre uniforme (« Comeback · D-3 » / « MV out · 3d ago »), lien « All » (self-link) retiré. Lib pure + 6 tests.
5. **`feat/top-rated-periods`** — Top Rated Month/Year/All-time avec la BONNE sémantique (MVs SORTIS dans la fenêtre — l'ancienne fenêtrait la date de pose des notes : périodes indiscernables). Week abandonnée (structurellement vide). Segmented control client préchargé, badge « New » < 7 j, deltas retirés (sans objet). 7 tests.
6. **`feat/comments-reddit-polish`** — permalinks par commentaire (ancre + timestamp cliquable + flash :target), rail de repli à TOUS les niveaux, auto-repli score ≤ -3, cap d'indentation depth 6. Volume prod (14 comments) → zéro changement DB.

**Constat couverture scraping** (demande « tous les artistes sont-ils cherchés ? ») : 112/112 groupes ont une source YouTube, 0 source périmée, crons quotidiens verts — l'infra est saine ; l'impression « peu de MVs » = cadence réelle (~14 MVs sortis/30 j sur le roster) AMPLIFIÉE par le bug §3.17 (MVs perdus) et les solos de membres (YEONJUN, KIHYUN, HAN… — leurs MVs ne portent pas le nom du groupe, limitation connue). **Re-backfill global post-fix : +76 MVs récupérés (871 → 949), 1 811 units, 0 sur-attribution vérifiée.**

## 2026-07-11 — Perf/ingénierie : Promise.all home, policies feedback, comeback-ingest batché

**Branche** : `fix/eng-batch` (6d48af5). **Quoi** : profile+follows de la home en `Promise.all` ; migration 0041 (policies `feedback` recréées avec `(select auth.uid())` — les 0036/0037 avaient réintroduit le pattern initplan nu) ; `ingestComebacks` dé-N+1 (2 pré-fetch batchés + décision mémoire + insert par paquets de 100 avec repli ligne-à-ligne — l'ancienne boucle faisait 1-2 requêtes séquentielles PAR candidat, ~200 entrées wikipedia/run). **Vérification** : advisors re-runés — `auth_rls_initplan` à 0, reste = baseline INFO ; 523 tests verts. Le run scraper du lendemain confirme le comportement batché (scrape_log).

## 2026-07-11 — Contenu : slots hebdo synthétiques des shows (P0.8 tranché) + 4 groupes fantômes remplis

**Branche** : `feat/synthetic-show-slots` (c507f13). **Quoi** : (1) `generateShowSlots` — les 6 music shows affichés sur calendrier + week glance AVANT publication des lineups (« Lineup TBA »), calculés à la lecture comme les anniversaires (jamais en DB), clampés à maintenant, dédupliqués par (show, jour KST) contre les épisodes réels — home dédup contre les épisodes GLOBAUX (jamais « TBA » quand le lineup est connu) ; global uniquement (un slot n'a pas de groupe), pas de push, pas d'iCal ; 7 tests aux instants UTC vérifiés à la main. (2) Groupes fantômes 0 event/0 MV (VIVIZ — suivi par un vrai user —, ASTRO, MCND, ZICO) : leurs chaînes officielles étaient scrapées mais leurs MVs vivent chez les LABELS (piège playlist uploads §2) ; 4 chaînes labels vérifiées par MVs réels via l'API (BPM Entertainment, fantagio, TOP MEDIA, HYBE LABELS ; 1theK écarté = distributeur multi-artistes) ; backfill +41 MVs (ASTRO 18, MCND 13, VIVIZ 6, ZICO 4), 0 sur-attribution vérifiée. **Décision** : P0.8 tranché OUI (mandat contenu délégué par Rudy 2026-07-11) — le calendrier futur était structurellement mince (23 events, 81 % des groupes sans rien), la grille hebdo fixe des shows est le seul levier read-time.

## 2026-07-11 — Design : exécution du thème (rayons tokens, cartes account dé-v1, error.tsx)

**Branche** : `fix/design-coherence` (2d6a8aa). **Quoi** : rayons px → tokens à équivalence exacte (`rounded-[10px]`→`lg` etc., 39 fichiers, zéro changement visuel — `--radius` propage à nouveau) ; cartes /account dé-v1 (`rounded-2xl`+`shadow-soft` → panneau hairline) ; `error.tsx` aligné sur la 404 (gradient-text, font-heading, buttonVariants) ; `theme-toggle` `text-white`→`text-primary-foreground` (contrat Midnight) ; emerald→`text-teal`, cœurs red-500→token `--live`, opacités disabled unifiées. Issu de l'audit multi-agents 2026-07-10 (dimension design, contre-vérifiée).

## 2026-07-11 — A11y : AA sur le thème par défaut

**Branche** : `fix/a11y-aa` (fba243e). **Quoi** : `--faint` sombre 0.514→0.62 oklch — **5.10:1 sur --card / 5.33:1 sur --background** (avant 3.3:1, sous AA : nav mobile, en-têtes calendrier, stats) ; label de type d'`event-card` sur `EVENT_TYPE_COLORS` calibrés (le hex de marque pastel type ILLIT ≈ 1.4:1 rendait illisible le seul encodage du type) ; ticker pausable (bouton focusable — WCAG 2.2.2, hover inexistant au tactile) ; header-search en vrai combobox ARIA + live region compteur de résultats (4.1.2/4.1.3) ; ring statique de /search → `focus-within` (2.4.7) ; messages push-toggle en `role=alert` (lot UX). Ratios recalculés par script (OKLCH→sRGB→WCAG), pas à l'œil.

## 2026-07-11 — UX : les points d'abandon (dialog mobile, échecs silencieux, vrais 404)

**Branche** : `fix/ux-abandonment-points` (876b653). **Quoi** : `ui/dialog` scrollable (`max-h-[calc(100dvh-2rem)]` + `overflow-y-auto`) + bouton X — l'onglet Artist de « Contribute » (~780 px) rendait Submit inatteignable au mobile sans fermeture visible ; try/catch+toast sur follow/onboarding (échec silencieux, error boundary en plein funnel post-signup) ; confirmation avant « Reset URL » iCal ; copy push « Daily » → « Push notifications » + prefs grisées sans abonnement ; report de commentaire `window.prompt` → Dialog (prompt ignoré par les webviews) ; **soft-404 soldé** — le `loading.tsx` racine forçait le streaming du shell (statut 200 figé avant tout `notFound()`, poison pour le sitemap R2) → skeleton re-scopé par segments listes via `PageSkeleton`, route groups `(home)/` et `groups/(list)/`. **Vérification** : build prod local — `/groups/zzz` → **404**, pages réelles → 200 ; 516 tests.

## 2026-07-11 — Photos membres : nettoyage des fausses + self-host Storage (R4)

**Branche** : `feat/member-photos-selfhost` (9e392c9) + exécution prod. **Quoi** : l'audit a trouvé ~15 photos FAUSSES (graphiques « calendrier du mois » kprofiles servis comme visages de RM/Jin Jin/Renjun/Kwangjin/Chan/Eunwoo, photos du mauvais membre — MJ→Seongwu, Wyatt→MK, Ricky→Hanbin, Jonghun→Seunghyun, clusters TREASURE indécidables) — le self-host prévu les aurait figées. `clean-member-photos.ts` : 14 NULL-ifiées (liste revue à la main ; partages légitimes conservés — Soojin idle↔solo, Youngseo illit↔alldayproject via canonical_id) + re-dérivation kprofiles STRICTE (format galerie seul, le « pairing par ordre » fautif est absent) → 3 récupérées (RM, Renjun, Ricky). `selfhost-member-photos.ts` : bucket public `member-photos`, download UA + repli proxy Cloudinary → **492/492 rapatriées, 0 échec** ; `photo_url` = 100 % Storage (492) + 42 NULL (fallback initiale). Hotlinking kprofiles/up.kpop.re éliminé, re-scrape fraîcheur devenu inutile.

## 2026-07-11 — Data : cause racine des doublons music_show (0040) + dédup same-source

**Branche** : `fix/music-show-stage-url` (a91095a). **Quoi** : colonne dédiée `events.stage_url` — l'enrichissement stage-links écrivait la vidéo du passage dans `source_url`, partie de la clé d'idempotence unique → chaque re-scrape carrd réinsérait une row (14 paires au 07-05, 16 au 07-10, le bug grandissait). Migration 0040 appliquée : 32 rows migrées (stage → stage_url, carrd restauré), 16 doublons purgés (0 réf FK vérifiée), **index unique partiel** `(group_id, start_at) where music_show`. `eventHref` route sur `stage_url` — grouping/iCal/digest en dérivent, un seul point de bascule. Piège d'exécution : la purge doit précéder la restauration (contrainte unique 4-tuple, constaté au 1ᵉʳ apply). + `ingestComebacks` : la dédup ±3 j couvre désormais la MÊME source (kpopofficial poste placeholder puis album finalisé sous 2 URLs — doublon réel fromis_9, purgé, idem tripleS). SCRAPING §3.14 soldé + §3.15 créé. **Vérification** : SQL prod — 0 doublon, 0 source_url YouTube résiduel, 148−16=132 rows.

## 2026-07-11 — CI verte après 18 jours rouges : hourCycle h23

**Branche** : `fix/ci-hourcycle-h23` (18d7379). **Quoi** : `kstTime24h` passait par `hour12: false`, que l'ICU de Node 20 (CI) résout en cycle **h24** — minuit KST rendait « 24:30 » au lieu de « 00:30 » → `date.test.ts:82` rouge sur **chaque run depuis le refactor du 17/06 (~68 runs, dernier vert #180)**, invisible car personne ne regardait la CI après merge. Fix `hourCycle: 'h23'` (déterministe cross-ICU — corrige aussi « 24:00 KST » possible sur de vieux navigateurs pour les drops de minuit) + checkout/setup-node v5 + Node 22 + **règle CLAUDE.md : vérifier le run CI via l'API GitHub après chaque merge**. **Vérification** : run #249 vert, tous les merges suivants de la session verts. Constat : le job e2e est « skipped » depuis toujours (`E2E_ENABLED` jamais posée — action GitHub UI Rudy, la note « CI e2e active » de PROJECT était fausse).

## 2026-07-05 — R3 : export iCal par token (+ 2 bugs réels découverts en route)

**Branche** : `feat/r3-ical-feed` (7 commits). **Quoi** : feed .ics perso par token — migration 0039 `calendar_feeds` (table dédiée : profiles est SELECT-public, un token y fuiterait à tout anon), générateur RFC 5545 pur (folding byte-aware UTF-8 75 octets, CRLF, UID stables, DTSTAMP déterministe), mapping domaine (épisodes music show fusionnés = 1 VEVENT « Music Bank — H2H, izna +1 », anniversaires all-day sur le jour KST avec année dans l'UID), route `GET /api/ical/[token]` (404 uniforme, cache CDN 1 h), section /account (Enable lazy, copy URL, Reset). V1 free intégral. **Vérification** : 515 tests (23 nouveaux) ; flux réel — Enable via l'UI → token en DB → curl du .ics → 21 VEVENTs corrects (épisode futur groupé, stages passés individuels, release, anniversaires all-day). **Bugs réels trouvés par le test du feed** : (1) **doublons DB music_show** — l'enrichissement stage-links change `source_url` qui fait partie de la clé d'idempotence du scraper → le scrape suivant réinsère la row carrd (14 paires en prod) ; dédup display-level livrée dans `groupMusicShowEpisodes` (la row enrichie gagne — corrige aussi l'app), cause racine au BACKLOG ; (2) **le golden path E2E détruisait des données** — `getByRole({ name: 'Follow' })` matche « Unfollow » par sous-chaîne → chaque run désabonnait un groupe du compte test (le compte réel de Rudy !) ; fix `exact: true`, follows restaurés (6 — à vérifier par Rudy). **Décisions** : pas de rate-limit V1 (token 122 bits + CDN) ; feeds filtrés multi-calendriers = premium futur.

## 2026-07-05 — Fix CI : job e2e stable (build prod + specs durcies)

**Branche** : `fix/ci-e2e` (e3027b8). **Quoi** : tous les runs CI du jour étaient rouges depuis l'activation du job e2e le matin. Trois causes réelles trouvées en reproduisant le mode CI en local : (1) dev server Turbopack froid compilant chaque route pendant 28 tests parallèles → timeouts ; fix = step « Build (production) » dédié + `next start` comme webServer CI ; (2) **violations strict-mode latentes** — badges landing en double dans le DOM, et le header search rend son propre panneau (« Top result », « No results ») dès que `?q=` est dans l'URL → doublons avec la page /search ; en dev l'hydratation lente masquait la course, un serveur rapide la révèle ; fix = `.first()` + assertions scopées `main` ; (3) golden path auth en double (chromium+mobile) sur le **même compte** partagé (mutations follows + signOut Supabase global) → interférences ; fix = chromium seul. + `retries: 1` et `workers: 2` en CI. **Vérification** : 4 runs CI-mode locaux consécutifs verts ; mode dev inchangé. **Leçon** : un E2E vert en dev ne prouve pas le mode prod — les courses d'hydratation changent de camp.

## 2026-07-05 — SEO programmatique (R2) : sitemap 1403 URLs, JSON-LD, OG dynamiques

**Branche** : `feat/seo-programmatic` (4 commits). **Quoi** : (1) **sitemap dynamique — 5 routes statiques → 1403 URLs** (groupes non-solo, 826 MVs avec lastModified réel, ~490 artistes canoniques ; exclusions = redirects ; revalidate 86400 ; client anon nu, pas de cookies dans ce contexte) ; (2) JSON-LD : MusicGroup sur les fiches groupe (sameAs = links sociaux, foundingDate), VideoObject sur les MVs (+aggregateRating /10 si noté) via helper `JsonLd` (échappement `<`) ; (3) metadata manquantes : /calendar, /search, /mvs (canonical), /artists/[slug] (aucune avant), og sur /mv ; (4) OG images dynamiques par groupe (« Next: {drop} — {date} KST ») et par MV (titre + groupe + date), version marque. **Pourquoi** : audit acquisition 2026-07-05 — ~940 pages invisibles des moteurs, zéro donnée structurée, une seule OG statique ; le SEO programmatique est le canal d'acquisition passive n°1 sans budget. **Vérification** : 1403 `<loc>` servies ; JSON-LD rendu avec données réelles (aespa : sameAs 8 links) ; OG PNG vérifiées visuellement (aespa affiche son vrai prochain drop « KISS N TELL — Jul 24 KST ») ; 501 tests + E2E verts. **Décisions** : Event schema rejeté (pas de page dédiée, venue/offers exigés) ; OG photo+Archivo = itération backlog (fonts custom par génération + images distantes = L) ; **vigilance** : les ~490 pages membres sont thin — si Search Console le signale, retirer les artistes du sitemap (décision page-pruning de juin).

## 2026-07-05 — Boucle push complète (R1) : opt-in onboarding + préférences par type

**Branche** : `feat/push-loop` (4 commits). **Quoi** : (1) le digest push deep-link vers `/calendar` (avant : `/`) ; (2) **étape opt-in notifs dans l'onboarding** juste après le follow — le funnel ne proposait jamais le push, moteur de rétention n°1 ; in-component (une route séparée retombait sur la garde `followed.size>0`), toutes les branches sortent du funnel (denied/unsupported → Continue, iOS Safari → hint d'install) ; (3) **préférences par type** sur /account (5 toggles, état optimiste) branchées aux deux crons via `Map<userId, Set<type>>` (1 query `.eq(enabled,false)` par cron, pas de N+1 ; param optionnel des builders purs = zéro régression). **Pourquoi** : audit rétention 2026-07-05 — `user_notification_settings` était une table fantôme (jamais lue, aucune UI), les crons arrosaient tous les abonnés. **Vérification** : 501 tests (6 nouveaux) ; toggle réel via login E2E → row en DB → persistant au reload → restauré ; **preuve de bout en bout** : digest hebdo déclenché avec music_show OFF → push reçu « Your k-pop week: 1 event » (la release i-dle seule, le Music Bank à 4 groupes suivis exclu). **Décisions** : zéro migration (policy RLS FOR ALL own-rows en place depuis 0002) ; absence de row = activé (pas de seed) ; frontière free/premium posée — on/off par type = free, `lead_time_minutes`/multi-rappels = premium futur (default 1440 intact, rien construit) ; concert/other non exposés. À noter : les creds E2E de `.env.local` pointent sur le compte réel de Rudy, pas kstage-e2e.

## 2026-07-05 — Music shows : regroupement par épisode à l'affichage

**Branche** : `feat/music-show-grouping`. **Quoi** : un épisode de music show stocké N lignes (une par groupe du lineup) s'affiche désormais en **1 carte** avec le lineup en sous-titre (« ATEEZ, Hearts2Hearts, izna +2 ») sur home (queue + hero + preview landing), week glance, calendrier, search — et le digest push agrège pareil (« Music Bank (5 artists) »). **Pourquoi** : le Music Bank du 10/07 apparaissait 5 fois à l'identique — redondance visible dès la home. **Comment** : fonction pure `groupMusicShowEpisodes` dans `grouping.ts` (clé `title|start_at`, title = enum fixe de 6 shows) ; **prédicat d'exclusion : seules les lignes au href interne fusionnent** — après enrichissement stage-links chaque ligne porte SON stage YouTube par groupe et reste individuelle ; groupement APRÈS le filtre follows (lineup = tes groupes) et AVANT les caps (un épisode ne mange plus 5 slots de queue) ; carte groupée → deep-link jour du calendrier (seul « lieu » commun au lineup) ; compteurs (chips, cellules, week glance) suivent par construction ; ticker non touché (déduplique déjà). **Vérification** : 495 tests unitaires (12 nouveaux sur fixtures prod) ; 28/28 E2E ; visuel réel — calendrier 10/07 : 1 carte + lineup + href jour ✓ ; search : épisode passé « aespa, Fifty Fifty, MEOVV +3 » groupé ✓. **Décisions** : lineup en texte (pas de liens imbriqués dans le root Link) ; pas de migration DB ni de changement scraper (affaire d'affichage) ; l'idée « show comme entrée suivable » reste NON faite (backlog).

## 2026-07-05 — Quick wins UX : partage MV + hint install iOS

**Branche** : `feat/ux-quick-wins`. **Quoi** : `ShareButton` ajouté sur `/mv/[slug]` (top-right du player, symétrie du BackButton — pattern ArtistHero) ; `IosInstallHint` monté en fin de colonne centrale de la home connectée (auto-gated Safari iOS hors standalone). **Pourquoi** : deux composants finis qui dormaient — le partage n'existait que sur les fiches artiste, le hint que sur /account. **Vérification** : Playwright réel — clic Share → toast « Link copied » + URL dans le presse-papier ; login E2E en UA iPhone → hint visible sur la home connectée, absent en desktop/landing ; 28/28 E2E. **Décisions** : pas de ShareButton sur les cartes event (root `<Link>`, bouton imbriqué invalide) ; pas de hint sur la landing (funnel signup non dilué). Vérifié au passage : le toast succès des suggestions existait déjà (item backlog clos sans code). **Incident réparé en route** : `NEXT_PUBLIC_SUPABASE_URL` vidée dans `.env.local` (édition du matin, valeur coupée au lieu de copiée) → toutes les pages en 500 en local ; valeur restaurée.

## 2026-07-05 — Journal de bord versionné

**Branche** : `docs/journal`. **Quoi** : création de ce fichier (seed rétroactif depuis PROJECT.md §9), PROJECT.md §9 raccourci à l'état courant, règle d'entretien ajoutée à CLAUDE.md. **Pourquoi** : demande Rudy — tenir les docs comme un journal de bord ; l'historique daté s'accumulait dans PROJECT.md §9 qui devenait illisible. **Décisions** : une entrée par merge ; l'état courant reste dans PROJECT.md ; les décisions produit cross-session vont aussi dans la memory `project_decisions_ledger`.

## 2026-07-04 — Plan de reprise : socle sécurité + rétention (5 lots)

**Branches** : `chore/deps-undici`, `fix/rate-limit-atomic`, `chore/e2e-search-feedback`, `chore/csp-enforce`, `feat/weekly-digest` (commits 9d79916 → 827a0ca). **Quoi** : (1) undici 7.28.0 — les 7 advisories GitHub tombent à 0 ; (2) rate-limits **atomiques** via RPC `consume_rate_limit` (migration 0038, advisory lock) sur 5 writes dont un cap nouveau 20/24h sur push-subscribe ; (3) E2E `/search` (6 tests) + widget feedback (3 tests, UI sans submit) ; (4) **CSP en enforce** en prod (report-only en dev), `unsafe-eval` retiré en prod ; (5) digest **hebdo** « Your k-pop week » le lundi (fenêtre 7 j, même cron — Hobby 1×/jour). **Vérification** : probe SQL atomicité `tttff` (cap 3) ; 0 violation CSP sur 7 pages prod ; 28/28 E2E contre le build enforce ; push hebdo réel reçu (`{edition:weekly, sent:2}`). **Décisions** : nonces CSP rejetés (forcent le rendu dynamique global, tue static/ISR ; `style-src` nonce impasse avec les attributs `style=""` React) → gated pré-ouverture publique ; bug latent attrapé par la vérif enforce : `connect-src` ne couvrait pas `wss://*.supabase.co` (Realtime commentaires). Docs : `RISKS.md` créé (jina SPOF, plafonds free tiers ~45 $/mois, minimum maintenable). Baseline advisors élargi : +2 warnings intentionnels (deny-all rate_limit_hits, SECURITY DEFINER consume_rate_limit).

## 2026-07-02→04 — Refonte « Data Desk » + bascule qualité data

**Branches** : 4 merges sur main (dont `feat/design-data-desk`, `feat/post-redesign-hardening`, `feat/landing-search-stages`, `feat/audit-hardening`). **Quoi** : refonte visuelle complète — tokens oklch (thèmes Daylight/Midnight), typo Archivo condensée (labels), nav 5 items, home 8 modules (ticker, hero sur le dernier MV, queue, week glance, fresh drops), calendrier, Drops, fiches groupe/MV, `/search` (recherche live multi-termes), profil, landing triée par notoriété YouTube. **Data** : purge de **202 faux MVs** (teasers, behind, sketchs — `SCRAPING.md §3.13`) → 815 MVs propres ; gates scraper durcies (blacklist étendue + durée ≥ 75 s). **Stage links** : events music_show enrichis quotidiennement vers la vidéo YouTube du stage (`SCRAPING.md §9`). Widget **Feedback** (table `feedback`, 2/24h, `/admin/feedback`) — canal de signalement des fausses données. Audit global final : 4 bugs, 2 DRY, 7 UX (commit 3013df9). **Pourquoi** : « si de faux MVs réapparaissent je devrai fermer l'app » (Rudy) — la qualité data est existentielle ; le design pastel ne différenciait pas. **Décisions** : popularité = `sources.subscriber_count` (Spotify inutilisable en dev-mode) ; couleurs Data Desk mv=release=teal ; wording « Drops/MV ».

## 2026-06-13→16 — P0 data (couverture) + P1 hardening + thème

**Quoi** : scraper YouTube réécrit sur `playlistItems.list` (27 units/run vs 1 600) ; couverture élargie 4 → 44 groupes (discovery oembed multi-agents, backfill 108 → 402 MVs, 0 sur-attribution) ; matching kpopofficial élargi (+9 events dont 5 futurs) ; SPOF kpopofficial cassé (Wikipedia « 2026 in South Korean music » = 2ᵉ source, cœur partagé `comeback-ingest.ts`, dédup cross-source ±3 j) ; music shows : couverture = semaine courante documentée (pas un bug parser — les sources ne publient que tardivement). P1 : SEO pages groupes, advisors sécurité (0033-0035 : revoke handle_new_user, leaked-password activée, buckets listing), perf RLS `(select auth.uid())` sur 21 policies, helper CRON_SECRET constant-time, Vitest env node (suite 29 s → 6 s). Thème Daylight/Midnight + refonte handoff design (couleurs→tokens, ombres, labels mono). **Vérification** : advisors re-runés à 0 (hors baseline acceptée) ; fixture kpopofficial réelle → bug de couverture découvert et corrigé (migration `.gspb-dynamic-title-element`). **Décisions** : critère top-groupes = subs YouTube (Spotify followers inaccessibles, vérifié en direct).

## 2026-06-12 — Audit projet + direction reset

**Quoi** : audit complet vérifié en prod (`AUDIT_PROJET_2026-06-12.md`) : 320 events dont **8 futurs seulement**, 82 % des groupes sans event, 100 % du futur dépendant de kpopofficial — la donnée, pas le code, est le chantier. BACKLOG réécrit data-first (P0 data → P1 quick wins → P2 habitude). **Décisions (Rudy)** : pas de date de soft launch ; objectif = **V1 assez bonne pour retenir dès le premier utilisateur** ; toute feature dépendante du nombre d'users gelée jusqu'à audience réelle (règle de gel).

## 2026-05-29→30 — MVP terminé + V2 beachhead

**Quoi** : MVP 9 étapes clôturé (auth, follows, scraping YouTube/kpopofficial/6 music shows, push, suggestions communautaires + modération admin, SEO/landing/a11y Lighthouse 100). Post-MVP : home 3 colonnes ; Phase 4 community (migration 0009 : `event_ratings`, `comments` + votes Reddit-style, tri top/new, soft-delete sur `/mv/[slug]`) ; member pages canonical (0011-0013 : `members.slug/photo/status`, `canonical_id` self-FK — 1 page par personne, tabs Groups/Solo) ; trigger `handle_new_user()` (0015) ; redirect 308 solos. Seed photos kpopnet CC0 (349/833 patchés). **Décisions** : V2 beachhead = ratings+commentaires ancrés aux events scrapés (pattern hltv : la data attire, la commu retient — pas de forum avant audience).

## 2026-05-23→28 — MVP étapes 1-7 (setup → scraping)

**Quoi** : setup Next.js 16 + Supabase + Vercel ; modèle 8 tables + RLS ; frontend basique ; auth + follows ; pipeline YouTube Data API (premieres) ; push Web Push API (SW à la main) ; comebacks kpopofficial. **Leçons (étape 6)** : Vercel Cron déclenche en **GET uniquement** (bug latent corrigé : scrape-youtube était POST-only, jamais déclenché) ; Next 16 = Turbopack → `@serwist/next` (webpack) inapplicable, SW manuel suffit pour du push pur ; `pushManager.subscribe` peut throw (navigation privée, push service indispo) → try/catch obligatoire côté UI. **Décisions** : dbkpop abandonné (mort), kpopping écarté (anti-bot) ; Vercel Cron primaire (limite Hobby 1×/jour cohérente avec le besoin).
