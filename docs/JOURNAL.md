# JOURNAL — journal de bord KStage

> **Une entrée par lot mergé sur `main`** (ou décision structurante), la plus récente en haut. L'état _courant_ du projet vit dans `PROJECT.md §5` ; ici c'est l'historique daté — le pourquoi, la vérification, les décisions. Règle d'entretien : `CLAUDE.md` § Journal de bord.
>
> Format : `## AAAA-MM-JJ — titre` puis **Branche/commit** · **Quoi** · **Pourquoi** · **Vérification** · **Décisions**.

## 2027-01-02 — Moins d'images chez Cloudinary, et le temps de calcul mesuré

**Branche** : `feat/moins-de-cloudinary`.

**Pourquoi** : 14 crédits sur 25 en trente jours, dont 11 pour fabriquer des tailles d'images. Chaque image y compte une fois par taille. Et Vercel met un site en pause au-delà de quatre heures de calcul par mois : rien chez nous ne dit où nous en sommes.

**Fait**

- Une seule petite vignette par artiste (`thumbnail`), au lieu de huit tailles entre 40 et 96 pixels. Sept largeurs possibles pour les autres images, au lieu de dix-huit. Tout le site vu par trois appareils : 6 900 images fabriquées au lieu de 9 100.
- Chaque robot note son temps de calcul dans son journal, à côté de ce qu'il lit. Le contrôle du matin signale celui qui dépasse une minute.

| Erreur                                                                                                                                    | Cause                                                                                                                                                                       | Garde-fou                                                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| L'anniversaire de Kai était celui d'un membre de SuperM, celui de Taeyeon et de Seulgi, de GOT the beat. Vingt et un artistes dans ce cas | Un soliste a une fiche dans chacun de ses groupes, et aucune ne valait mieux qu'une autre : la première lue l'emportait. Les groupes ajoutés ce matin en ont amené beaucoup | À égalité, le groupe qui existe encore, puis le plus ancien. Un essai dans `calendar-month.test.ts` : Kai chez EXO, Yohan chez WEi |
| La même photo de groupe se fabriquait en 40, 48, 56, 64, 72, 80, 92 et 96 pixels                                                          | Chaque écran choisissait sa taille                                                                                                                                          | Le contrat `thumbnails`                                                                                                            |

## 2027-01-02 — Chaque robot dit ce qu'il lit dans la base

**Branche** : `feat/mesure-du-trafic`. Migration 0117 (`birth_month`), passée en prod avant la fusion.

**Pourquoi** : le trafic de Supabase ne se voit que dans son tableau de bord. Rien chez nous ne l'aurait signalé.

**Fait**

- Le client des robots compte ses demandes et ce qu'elles pèsent. Chaque passage l'écrit dans son journal (`details.traffic`), et le contrôle du matin signale un robot qui lit plus de 60 Mo d'un coup (`heavy_robots`).
- Un robot ne vide plus que les listes qu'il change. Ils vidaient tout, une trentaine de fois par jour, même la sauvegarde.
- Un mois du calendrier ne lit que ceux qui sont nés ce mois-là : 223 Ko à la première ouverture, au lieu de 962. Gardé une heure au lieu d'un quart d'heure.

**Vérification** : les douze mois de 2027 comparés avant et après, 2 070 anniversaires, tous identiques sauf un, celui de Takuto.

| Erreur                                                                                                    | Cause                                                                                             | Garde-fou                                                                        |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Takuto (TOZ) n'avait pas d'anniversaire, et sa page menait à celle de Takuto (N.TOP), né six ans plus tôt | Les deux fiches étaient reliées comme une seule personne, du temps où le wiki n'avait qu'une page | Le contrôle du matin `linked_strangers` : deux fiches reliées, nées à deux dates |

## 2027-01-02 — Le quota de Supabase, dépassé par nos propres essais

**Branche** : `fix/trafic-supabase`.

**Pourquoi** : Supabase a prévenu Rudy. Depuis le 8 décembre, 7,2 Go servis depuis son cache et 5,7 Go depuis la base, sur 5 et 5 offerts par mois. Passé le 1er février, un nouveau dépassement fermerait le site. Le compteur repart de zéro le 8 janvier. Personne ne visite encore le site : en 24 heures, les deux tiers des 370 000 demandes venaient des essais de la CI.

| Erreur                                                                                                                            | Cause                                                                                                                            | Garde-fou                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Chaque passage de la CI téléchargeait 45 Mo de photos : 3 Go le 2 janvier, sur 5 par mois                                         | En ligne, Cloudinary sert les photos. En CI, il n'est pas réglé : le navigateur les prenait une à une dans la base               | Les essais ne chargent plus d'images, et l'un d'eux le vérifie                                                         |
| La première page ouverte en faisait calculer jusqu'à neuf au serveur, et 200 à 400 Ko de base avec elles                          | Depuis le 23 décembre (`51a850b`), les onglets et une page de chaque sorte se chargent d'avance, pour tout le monde              | Ce chargement attend la deuxième page, ou l'appli installée. Un essai le vérifie. À la souris, le survol suffit encore |
| Tous les artistes, tous les concerts ou tous les anniversaires étaient relus à chaque page : de 45 à 270 Ko à la fois             | Ces listes, les mêmes pour tous, se lisaient avec les cookies du visiteur. Leur réponse ne pouvait donc pas resservir au suivant | Le contrat `whole-tables` refuse de lire une table entière pour un seul visiteur                                       |
| Le robot des clips relisait tous les membres pour chaque chaîne de soliste : 313 fois la veille, 30 Mo, et deux fois plus ce soir | `loadHomes` lit la table entière. Elle était appelée dans la boucle, pour ne garder qu'un nom ou deux                            | `homesOf` ne lit que les groupes de ce soliste. Les 342 solistes ont les mêmes groupes qu'avant                        |

**Vérification** : copie locale du site, chaque demande pesée à la porte de la base.

| Page                          | Avant                 | Après              |
| ----------------------------- | --------------------- | ------------------ |
| Émissions                     | 29 demandes, 172 Ko   | 5 demandes, 4 Ko   |
| Page d'aespa                  | 79 demandes, 229 Ko   | 16 demandes, 14 Ko |
| Concerts, deux groupes suivis | 81 demandes, 331 Ko   | 0                  |
| Accueil, deux groupes suivis  | 99 demandes, 380 Ko   | 12 demandes, 10 Ko |
| Un passage complet des essais | 63 Mo avec les photos | 3,2 Mo             |

## 2027-01-02 — H.O.T. ne passera pas à la télé à chaque début

**Branche** : `fix/etiquettes-de-scene`. Trouvé en repassant les 1 409 scènes de 2026 avec les artistes ajoutés aujourd'hui, avant le robot de 21 h 28.

| Erreur évitée                                                                                         | Cause                                                                                                  | Garde-fou                                                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Huit titres de Show Champion donnés à H.O.T., dans quatre émissions, et Mashiro privée de son passage | « [HOT DEBUT] » et « [SOLO HOT DEBUT] » : l'étiquette de l'émission se lisait avec le nom de l'artiste | `creditOf` retire l'étiquette. Ce titre est dans ses essais, et les 1 409 scènes donnent le même artiste qu'avant                                                         |
| ViVi, de LOONA, aurait reçu les deux passages de BIBI lors de la relecture de demain                  | Leur nom coréen est le même, 비비, et seule ViVi l'avait en base                                       | Le nom est à BIBI. Depuis tout à l'heure, le robot des solistes ne donne plus un nom qu'un autre artiste porte. Les seize autres noms partagés ont été relus : sans effet |

## 2027-01-02 — Jung Kook, V, Jimin et Suga remontent dans les solistes populaires

**Branche** : `fix/solistes-en-activite`. Vu en relisant la liste après l'ajout des 108 solistes.

| Erreur                                                                                                                                                                        | Cause                                                                                                                                                    | Garde-fou                                                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Une soixantaine de solistes fermaient la liste « Populaires », derrière deux cents autres, et portaient « Rien depuis 2023 ». Jung Kook, V, Jimin et Suga en faisaient partie | Un artiste muet depuis deux ans passe à la fin. On ne comptait que leurs disques en solo, alors que BTS a sorti un album en 2026 et tourne dans le monde | `withHomeReleases` : un soliste est en activité tant que son groupe l'est. Un essai dans `order.test.ts` |

## 2027-01-02 — Cent huit solistes de plus, et chacun reconnu sous son seul nom

**Branche** : `fix/plafond-de-mille`.

**Pourquoi** : les membres des 141 groupes ajoutés aujourd'hui ont leurs propres disques. Taeyang, Kyuhyun, Yesung, Kim Junsu, B.I, Chuu, HyunA, Jessica, Tiffany, Suzy ou BamBam n'avaient pas de page. Le robot en créait quarante par nuit.

**Fait**

- Les 108 qui avaient un portrait ont leur page depuis 16 h 45, avec leurs comptes, leur agence, leurs fans, et les 44 sorties de 2026 qui étaient chez leur groupe. Calculées par le vrai robot sur une copie de la base, puis comparées ligne à ligne après l'écriture.
- 161 autres attendent un portrait (BoA, CL, T.O.P, Park Bom, Jaejoong, Lee Hyori, Kwon Eunbi, WOODZ…). Leur page arrive la nuit qui suit.
- Le robot des solistes crée toutes les pages en un passage. Il ne cherche plus les clips lui-même : `recover-mvs` passe deux heures après, et commence par eux.

| Erreur                                                                                                                                                                              | Cause                                                                                                                                                                             | Garde-fou                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| « Kei » n'était pas reconnue dans le programme de Show Champion. 147 solistes sur 234 ne l'auraient pas été sous leur seul nom, à la reprise des émissions du 8 janvier             | Depuis le 30 décembre (`128911c`), un prénom porté par deux personnes n'est pas deviné. Mais Kei a trois fiches, la sienne et une par groupe : elle comptait pour trois personnes | La lecture d'un programme est dans `on-air.ts`, avec ses essais. Entre deux vrais homonymes, c'est celui qui vient de sortir un disque |
| Mark de NCT, Soyeon d'i-dle, Mimi d'Oh My Girl, Minho de SHINee et UNIS allaient perdre leurs passages télé cette nuit                                                              | Un nom porté par deux artistes n'est donné à personne, et les nouveaux solistes en reprenaient dix-sept                                                                           | Le nom reste au premier, l'autre est « Mark (GOT7) », comme sur le wiki. Un essai, et le contrôle quotidien `shared_names`             |
| Au-delà de mille artistes, le robot des groupes et vingt et une autres lectures se seraient arrêtés sans le dire. Les chiffres de `/admin/stats` aussi, au-delà de mille événements | `.limit(1000)` passait pour une limite écrite. C'est le plafond de la base. `.limit(2000)` et `.limit(10000)` en rendent mille aussi                                              | Le contrat `whole-tables` refuse toute limite de mille ou plus                                                                         |
| Daesung était chez « Universal Music Japan »                                                                                                                                        | La maison de disques était lue avant l'agence. Lui seul a les deux                                                                                                                | Un essai dans `about.test.ts`                                                                                                          |
| WayV passait pour un soliste venu de SuperM                                                                                                                                         | La fiche de Ten chez SuperM mène à celle de WayV, et toute fiche qui menait ailleurs comptait pour celle d'un soliste                                                             | `homes.test.ts`                                                                                                                        |

## 2027-01-02 — Un filet pour les images, et des vignettes à la bonne taille

**Branche** : `fix/images-de-secours`.

**Pourquoi** : toutes les images du site passent par Cloudinary, dont la formule gratuite a une limite par mois. 286 pages sont arrivées en un jour, avec autant d'images neuves. Limite atteinte, le site entier perdait ses photos.

**Fait**

- Quand Cloudinary refuse une image, l'originale prend sa place. Essayé dans un vrai navigateur, Cloudinary coupé : accueil, groupes, calendrier et page d'EXO montrent toutes leurs images. Si l'originale manque aussi, sa case reste vide, sans icône cassée.
- Le contrôle du matin dit si Cloudinary ne répond plus (`cloudinary_down`).

| Erreur                                                                                                                                                               | Cause                                                                                                                                                                                                                                 | Garde-fou                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Une vignette de clip, l'image de 291 artistes, sortait à une seule taille : 25 Ko au lieu de 8 dans la grille des groupes, et floue en petit sur un téléphone récent | Depuis le 27 décembre (`5a5cd87`), son adresse retire les bandes noires avant de recadrer. `image-loader` ne lisait que la première des deux étapes, n'y trouvait pas de largeur, et rendait l'adresse telle quelle à tous les écrans | `cloudinary.test.ts` demande à chaque sorte d'image une autre largeur, et attend la même adresse à cette taille |

## 2027-01-02 — Le mille et unième artiste ne disparaîtra pas

**Branche** : `fix/mille-lignes`.

**Pourquoi** : la base rend mille lignes au plus, sans rien dire du reste. Les membres l'ont dépassé en août, et 121 anniversaires avaient disparu du calendrier. Les artistes sont passés de 455 à 741 aujourd'hui, et la nuit en ajoute.

| Erreur évitée                                                                                                               | Cause                                                                      | Garde-fou                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Au mille et unième artiste, les derniers de la liste auraient quitté le site, la recherche et vingt robots, sans une erreur | Vingt-trois lectures prenaient toute la table d'un coup                    | Le contrat `whole-tables` lit le code : une table d'artistes, de membres ou de chaînes se lit page par page, ou avec une limite écrite |
| La recherche de l'en-tête aurait perdu les portraits des solistes vers 250                                                  | Leurs numéros partaient tous dans l'adresse de la demande, trop longue     | Elle demande « les solistes », et plus la liste de leurs numéros                                                                       |
| Un passage arrêté en route aurait relu les mêmes artistes le lendemain                                                      | Le robot des clips manquants notait tout le monde à la fin, en une demande | Chacun est noté dès qu'il est lu                                                                                                       |

Le mois du calendrier se lit aussi page par page : le plus chargé compte 450 dates, et les prochains en auront plus.

## 2027-01-02 — Les passages télé de 2026 pour les artistes ajoutés

**Branche** : `feat/rattrapage-tele`.

**Pourquoi** : TEEN TOP, TEMPEST, NiziU, ONEWE, TNX ou BBGIRLS ont chanté dans les émissions en 2026, avant d'avoir leur page ici. Le robot des épisodes ne remonte qu'à 28 jours : leurs passages ne seraient jamais venus.

**Fait**

- `/api/cron/aired-shows` sait relire une seule émission de loin : `?show=music-core&since=2026-05-28&pages=400`. Le 28 mai est le jour du premier épisode en base.
- Six passages programmés le 3 janvier vers 8 h, un par émission, après l'arrivée des solistes de la nuit. **À retirer de `vercel.json` ensuite.**
- Les clips manquants sont cherchés deux fois par jour. Un soliste créé à 3 h 39 aura les siens le matin même, et plus le lendemain.

## 2027-01-02 — Les robots tiennent le coup avec 741 pages

**Branche** : `fix/robots-a-l-echelle`.

**Pourquoi** : KStage est passé de 455 à 741 pages dans la journée, sous-unités comprises. Chaque robot s'arrête au bout de cinq minutes, et plusieurs avaient été réglés pour deux cents artistes. Tous ont été relus avant leur passage du soir.

**Fait**

- **Apple Music** lit cent artistes par demande au lieu de 25, et les quatre boutiques en même temps : environ deux minutes pour les 576 pages connues. Vérifié en vrai : la même réponse par 25, 50 et 100, et 18 secondes pour les cent plus gros catalogues.
- **Les chaînes YouTube** sont relues à fond tous les quatorze jours, quel que soit leur nombre. C'était quinze par jour : cinquante jours pour en faire le tour, et 267 jamais relues.
- **Un robot qui se tait** donne l'alerte, même s'il n'est pas indispensable.

| Erreur                                                                                                        | Cause                                                                                                                 | Garde-fou                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Une centaine d'artistes n'auraient jamais eu leur discographie (vu avant le passage)                          | Le robot d'Apple lisait dans l'ordre de la base et s'arrêtait faute de temps, chaque jour au même endroit             | Il commence chaque jour plus loin. Test : 450 artistes, du temps pour cent, tous lus en dix jours                                              |
| Un robot arrêté par Vercel à cinq minutes ne laisse aucune trace                                              | Seuls les robots indispensables étaient surveillés pour leur silence                                                  | Les autres peuvent échouer, pas se taire : au bout de deux passages manqués, l'alerte part. Test                                               |
| Les portraits auraient pu prendre le temps des images qui suivent                                             | Leur temps se comptait à partir de leur début, pas de celui du robot                                                  | Ils s'arrêtent à quatre minutes de passage                                                                                                     |
| « [12:00] » de LOONA, sorti en 2020, daté de 2025                                                             | Ses disques ont changé de maison et sont revenus en ligne : MusicBrainz date cette édition-là, et on prenait son jour | Le disque garde son premier jour si c'est bien le même titre. Test                                                                             |
| « [+ +] », « [#] » et « [&] » de LOONA passaient pour un seul titre                                           | Les titres se comparent sans leurs signes, et il ne restait rien                                                      | Sans lettre ni chiffre, le titre entier compte. Test                                                                                           |
| L'icône Apple Music de 47 artistes ouvrait la boutique coréenne, celle de 73 l'anglaise                       | On montrait l'adresse telle que le wiki ou MusicBrainz l'écrit, pays compris                                          | La barre des liens passe par l'adresse qui suit le visiteur. Test sur ce que l'écran affiche                                                   |
| « Hot Mess » d'aespa et « Hot Sauce » de NCT DREAM seraient devenus des clips de H.O.T. (vu avant le passage) | Un groupe ajouté lit aussi la chaîne de son agence, et son nom se cherchait dans tout le titre, chanson comprise      | Le nom d'un groupe se lit hors des guillemets. Essayé sur les 6 749 clips et les dix chaînes d'agence à relier : plus un seul croisement. Test |

## 2027-01-02 — Cinquante-cinq artistes de plus, et des liens YouTube qui ne meurent plus

**Branche** : `fix/suites-sous-unites`.

**Qui** : 50 groupes et 5 solistes, ceux laissés de côté le matin. Une douzaine chantent en ce moment : CROSS GENE et UNB sont revenus en 2026, BOYFRIEND, MYNAME, FIESTAR, Fin.K.L, Baby V.O.X et JX aussi. Les autres ont compté (H.O.T., S.E.S., SS501, MBLAQ, B.A.P, U-KISS, ZE:A, APRIL, DKZ, TO1…). KStage a 641 artistes et 100 sous-unités.

**Comment** : le vrai robot des groupes a tourné à blanc sur leurs pages du wiki, et son résultat est allé tout droit en base, membres compris. L'empreinte des 322 fiches est la même des deux côtés. 30 personnes étaient déjà chez nous dans un autre groupe : elles sont reliées (trois membres de LATENCY viennent de cignature, Jaejoong et XIA de TVXQ!). Les moins suivis entrent en `monitored` : le robot les range lui-même parmi les « moins connus ».

**Contrôlé** : 42 chaînes YouTube, 52 pages Spotify et 52 pages Apple Music, ouvertes une par une et comparées aux chansons qu'on connaît ; une image par artiste, à l'œil.

| Erreur                                                                                 | Cause                                                                                                 | Garde-fou                                                                                                                                                      |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 9 liens YouTube sur 535 menaient à une page morte : Jini, Woochan, Park Woo Jin, Rei…  | On gardait le @ d'une chaîne, et ils en ont changé. Et on croyait le wiki sans demander à YouTube     | Chaque soir, le lien prend le numéro de la chaîne, qui ne change jamais, et une chaîne disparue part. Un nouveau lien n'entre que si YouTube la connaît. Tests |
| AOA « chez Virgin Music », KARD « chez UTA », LOONA « chez Mercury Tokyo »             | Leur agence coréenne est finie, et le distributeur étranger, noté sans date, passait pour la suivante | Sans date, il ne compte que s'il n'y a jamais eu d'agence avant. Comparé sur 3 104 fiches : 9 artistes changent, tous en mieux. Test                           |
| « Aura debut » et « Dream Drip » : deux sorties pour un disque                         | Aura avait sa propre sortie, créée le jour de ses débuts ; celle de tripleS est arrivée ensuite       | Contrôle quotidien `filed_under_sub_unit`                                                                                                                      |
| B.A.P serait devenu « BANG&JUNG&YOO&MOON »                                             | Quatre membres sont revenus en 2024 sous ce nom, et la page du wiki l'a pris                          | Un groupe qui ne chante plus garde le nom qu'on lui connaît. Test                                                                                              |
| Le calendrier de tout le monde fêtait les membres de groupes séparés depuis des années | La colonne de l'accueil les écartait, pas le mois                                                     | Ils n'y sont que pour qui suit le groupe. Test sur un mois entier                                                                                              |

## 2027-01-02 — Les sous-unités ont leurs disques, leurs clips et leurs dates

**Branche** : `feat/sous-unites`.

**Trouvé** en ajoutant les groupes des années 2010 : « Monster » d'Irene & Seulgi, les albums d'EXO-CBX ou de BSS n'étaient nulle part sur le site.

**Comment c'est rangé** : une sous-unité est une fiche de `groups` avec `part_of`, le numéro de son groupe. Elle a sa page (membres, clips, disques, dates, passages à la télé), mais tout ce qu'elle sort reste rangé chez son groupe, à son nom : qui suit EXO reçoit EXO-KASE. Les robots ne la cherchent jamais par son nom (« Moon », « NPC » sont des mots de tous les jours), seulement par sa page sur le wiki, son numéro MusicBrainz ou Apple. `loadSubUnits` est la seule porte, et le contrat `sub-units` le vérifie.

**En ligne** : 88 sous-unités de plus (100 en tout), avec leurs membres, et 78 clips à leur nom. Les prochaines arrivent seules : chaque nuit, avec les solistes, le robot lit les trois catégories du wiki et ajoute celles dont tous les membres sont d'un de nos groupes et qui ont sorti un disque.

| Erreur                                                                               | Cause                                                                                                                                       | Garde-fou                                                                                                                                 |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Environ 185 disques absents, et des sorties de 2026 jamais annoncées                 | MusicBrainz, Apple et le wiki rangent une sous-unité à part. On ne demandait que les disques du groupe                                      | Chaque robot de disques lit aussi les sous-unités, et range chez le groupe. Un test par robot                                             |
| « Horololo » d'EXO-CBX passait pour un clip d'EXO                                    | Seuls les membres étaient cherchés dans le titre d'un clip                                                                                  | `clipSingers` cherche aussi les sous-unités. Essayé sur les 854 clips concernés, 83 signés, relus un par un                               |
| La tournée d'EXO-KASE, en février, était sur la page d'EXO sans le dire              | La page d'un groupe n'écrit que la ville                                                                                                    | Le nom de la tournée y est : en tête quand il n'y en a qu'une, à chaque ligne sinon. Test                                                 |
| EXO-KASE est resté 38 fois parmi les inconnus des programmes télé                    | Les programmes écrivent le nom de la sous-unité, et elle n'en avait pas chez nous                                                           | `unitNamesOnAir` : son nom mène à son groupe, mais seulement autour d'une de ses sorties. Test                                            |
| « Label VSM Entertainment » chez WayV, et cinq autres agences collées                | Le robot jugeait que « Label V · SM Entertainment » et « Label VSM Entertainment » disaient la même chose, puisqu'ils ont les mêmes lettres | Il compte aussi les noms. Test, et les six corrigées en base                                                                              |
| Lucas (ex-WayV), Jimin (ex-AOA) ou Kangin revenaient au calendrier des anniversaires | Partis du groupe, ils restent notés dans une sous-unité d'autrefois                                                                         | Le calendrier ne lit pas les sous-unités : leurs membres y sont déjà, par leur groupe. Test sur un mois entier                            |
| L'accueil annonçait 680 artistes                                                     | Il comptait les sous-unités                                                                                                                 | Il ne compte que les groupes et les solistes. Test sur l'écran                                                                            |
| Jackson avait deux pages, une chez GOT7 et une en solo                               | Le wiki a renommé « Jackson Wang » en « Jackson ». On gardait l'ancien titre d'un soliste pour toujours                                     | Le robot suit un titre qui change, pour les solistes et les membres, sauf s'il mène à un groupe. Test ; 12 titres mis à jour dans l'essai |

**Contrôlé** à blanc, avec le vrai code et de vraies données : les 206 pages de sous-unités du wiki, les 854 clips, les 774 sorties (aucune ne change), les 457 groupes. Et à l'œil, sur la copie locale : les pages d'EXO, EXO-KASE, EXO-CBX, MAMAMOO+, BSS, AOA Black, SUPER JUNIOR-M, et décembre 2026.

**Pas encore contrôlé** : les disques et les clips que les robots vont trouver dans les prochains jours.

## 2027-01-02 — Un groupe qui s'est tu n'est plus « en activité »

**Branche** : `fix/groupes-en-pause`.

**Trouvé** en rejouant le robot des groupes sur les 369 groupes, une fois les 86 nouveaux ajoutés.

| Erreur                                                                                              | Cause                                                                                                                                                               | Garde-fou                                                                                                                                                        |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| f(x), GFRIEND, Lovelyz et cinq autres s'affichaient « en activité »                                 | Le wiki n'écrit pas toujours « hiatus » : il arrête seulement leurs années (« 2015–2025 »). On ne lisait que le mot                                                 | Des années finies depuis plus d'un an valent une pause. Test, et les 8 corrigés en base                                                                          |
| Yujin gardait sa page chez CLC, en sommeil, et pas chez Kep1er ; celle de MJ était chez une parodie | De deux groupes, la page allait au premier, même si l'autre seul chante encore. Et une fiche pouvait mener à une deuxième, qui menait à une troisième               | `main-page.ts` regarde si le groupe est en pause, puis si la personne l'est, et suit la chaîne jusqu'au bout. Deux tests ; 84 fiches reliées, 10 pages déplacées |
| 145 portraits refusés d'un coup par Wikimedia                                                       | Après son premier « trop de demandes », le robot continuait avec le portrait suivant                                                                                | Il patiente, demande encore deux fois, puis s'arrête jusqu'au lendemain. Test                                                                                    |
| VIVIZ s'affichait « Sous-unité de GFRIEND », ARTMS et Loossemble « Sous-unité de LOONA »            | Une sous-unité se devinait à ses membres, tous dans un plus grand groupe. Vrai aussi d'un groupe né après la fin d'un autre, et LOONA et GFRIEND venaient d'arriver | Il faut que le grand groupe chante encore. Test avec les vrais noms                                                                                              |
| « Ex-membre » illisible : contraste de 3,2 au lieu de 4,5                                           | La vignette entière pâlissait, texte compris. L'essai d'accessibilité ouvre la page de Stray Kids, qui n'avait pas d'ancien membre avant aujourd'hui                | Seule la photo pâlit. Test sur la vignette                                                                                                                       |

## 2027-01-02 — Un concert à plusieurs compte une fois

**Branche** : `feat/concerts-a-plusieurs`.

**Trouvé** en rangeant le « RBW Family Concert » de Taipei chez ses artistes : la liste des concerts l'écrivait une fois pour chacun.

| Erreur                                                                                                   | Cause                                                                                       | Garde-fou                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Six lignes de suite pour un seul concert, et six dates au compteur                                       | Un concert est rangé chez chaque artiste, et la liste montrait chaque rangement             | `together` les réunit : même titre, même soir, même salle. Une ligne, avec tous ses artistes. Deux tests                                        |
| « SUPER JUNIOR-D&E · 2027 SUPER JUNIOR-D&E Live Tour D&Estival: The 15/15 »                              | Le nom d'une tournée n'était lu qu'à la fin d'un titre, entre guillemets ou après « Tour: » | `tourName` le trouve aussi au milieu, ou sans rien pour l'annoncer. Comparé sur les 180 titres du wiki depuis 2025 : 12 changent, tous en mieux |
| « Mes groupes » choisi, puis plus personne de suivi : une page vide, sans bouton pour revenir à « Tous » | Le choix est gardé quand on revient sur la page, même quand il n'a plus de sens             | Il ne compte que si l'on suit quelqu'un : concerts et sorties du mois. Deux tests                                                               |

## 2027-01-02 — De Tokyo, la moitié des passages ne s'ouvraient pas

**Branche** : `feat/scenes-au-japon` (#346). Migration 0116.

**Trouvé** en cherchant les passages de NiziU depuis Tokyo : YouTube ne montrait aucune vidéo d'Inkigayo.

| Erreur                                                               | Cause                                                                                                     | Garde-fou                                                                                                                                                                                                                                |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Au Japon, 629 passages sur 1 429 menaient à « Vidéo non disponible » | MBC et SBS bloquent leurs scènes dans ce seul pays. On ne demandait jamais à YouTube où une vidéo s'ouvre | Le robot des clips le relit chaque nuit, pour tous les clips et tous les passages, sans une requête de plus. Celui des émissions cherche l'autre vidéo du même passage. Trois tests, dont un qui lit la carte comme un visiteur de Tokyo |

**À l'écran**, au Japon : l'autre vidéo du passage quand elle existe (214 sur 629 : le plan large de MBC, la prise unique de SBS) ; sinon, « Bloquée dans ton pays », et la carte mène à l'épisode. La page d'un clip le dit aussi. Ailleurs, rien ne change.

**Contrôlé** : les 632 vidéos de Music Core et d'Inkigayo, demandées une par une à YouTube depuis Tokyo.

## 2027-01-02 — La scène entière, pas celle d'un seul membre

**Branche** : `fix/la-scene-entiere` (#345).

**Trouvé** en ajoutant aux nouveaux artistes leurs passages à la télé depuis mai : leurs vidéos étaient souvent celles d'un seul membre, et les nôtres aussi.

| Erreur                                                                                         | Cause                                                                                                                                                                                   | Garde-fou                                                                                                                                               |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 42 passages ouvraient la vidéo d'un seul membre, d'un extrait ou du rappel du gagnant          | « FAN PICK CAM », « 원픽캠 » n'étaient pas reconnus. The Show écrit ses scènes avec un tiret long, qui ne comptait pas : les deux vidéos valaient autant, et la première postée gagnait | `stageScore` les écarte, compte le tiret long, et veut un jour ou un numéro d'épisode. Testé avec de vrais titres                                       |
| Cinq artistes ont chanté au Show Champion du 29 juillet, et huit autres attendaient leur vidéo | C'était un bilan, fait d'archives : « [BEST ROOKIE] … ». Il passait pour une émission ordinaire                                                                                         | Ces vidéos ne prouvent plus un passage, et un épisode qui n'a qu'elles est un bilan. Nouveau test, qui fait tourner le robot entier sur une fausse base |

**En base** : les 42 passages mènent à la scène entière, et 49 passages de 2026 rejoignent ONEWE, TNX, NiziU, TEMPEST, TEEN TOP, BBGIRLS, ICHILLIN', JUSTB et Girls' Generation. Trouvés sur les chaînes des émissions, et rattachés avec le vrai code.

## 2027-01-02 — La page de chacun est dans son groupe d'aujourd'hui

**Branche** : `fix/un-membre-deux-places` (#344).

**Trouvé** en suivant le passage de 12 h 28 : il a posé les 482 membres des nouveaux groupes, puis s'est arrêté avant leurs dates de naissance.

| Erreur                                                                                  | Cause                                                                                                                               | Garde-fou                                                                                                                                                               |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Le robot des groupes s'arrête au milieu                                                 | « Jang Hyeri », ancienne de Girl's Day, passait pour Hyeri. La même fiche écrite deux fois d'un coup, et la base refuse tout le lot | Une place par membre, les noms exacts d'abord. La fausse base des tests refuse maintenant le même envoi que la vraie : l'erreur y tombe mot pour mot sans la correction |
| Zhang Hao est chez ZEROBASEONE, qu'il a quitté ; Wonyoung allait passer d'IVE à IZ\*ONE | De ses fiches, la plus ancienne gardait la page                                                                                     | `main-page.ts` : la page va au groupe où la personne chante encore, et suit chaque jour. Contrôle quotidien `misplaced_pages`, qui remplace `people_hidden_by_solo`     |
| Une membre qui reçoit sa page de soliste perd le cœur de ses fans                       | Le cœur restait sur l'ancienne fiche                                                                                                | Migration 0115 : dans la base même, ses fiches, ses clips et les cœurs suivent. Essayée sur la copie locale                                                             |
| Tiffany s'appelle « Stephanie Young Hwang Hwang Mi-young »                              | Le wiki donne un nom par pays, un par ligne. On collait les lignes                                                                  | Le premier seulement. 61 pages relues une par une ; Jeon Somi et pH-1, déjà touchés, sont corrigés                                                                      |
| Les six membres de GFRIEND sans date ni vrai nom                                        | « a fictional universe », dans leur présentation, les faisait passer pour des personnages                                           | On lit l'étiquette « Fictional » du wiki, pas le mot. Test                                                                                                              |

**Aussi** : KOPIS a mis 138 secondes à répondre, sur les cinq minutes du passage. Il est lu pendant que les autres robots avancent.

**Contrôlé** à blanc, avec le vrai code, sur les 369 groupes et les 2 500 pages du wiki : une seule membre reconnue deux fois, 77 personnes reliées d'un groupe à l'autre et 10 pages déplacées, lues une par une.

## 2027-01-02 — Un clip remis en ligne reprend le jour de son disque

**Branche** : `fix/dates-des-clips` (#343).

**Trouvé** en préparant l'arrivée des groupes des années 2000 : leurs agences ont presque toutes refait leur chaîne YouTube un jour ou l'autre.

| Erreur                                                                                                   | Cause                                                                         | Garde-fou                                                                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dix ans de clips de FTISLAND datés du 15 mai 2017, SHINee qui débute en 2011, « NoNoNo » d'Apink en 2016 | Un clip prend la date de sa vidéo, et l'agence l'a republiée des années après | `clip-days.ts` : le wiki dit de quel disque vient chaque clip, et quel jour il est sorti. Sans cette preuve, la chanson suffit si l'artiste a republié plusieurs clips à la fois. Le robot des clips le refait chaque nuit, et note ce qu'il a bougé. Tests |

**Contrôlé** à blanc, avec le vrai code, sur les 6 729 clips de la base et les 9 119 disques du wiki : 58 clips changent, lus un par un. Écartés en route : un second clip de « THANK U » d'ATEEZ sept ans après le premier, les versions coréennes de Hi-Fi Un!corn, deux vidéos tournées par ONEUS pour ses fans.

**À retenir** : un résultat de plus de 250 000 caractères du navigateur est rangé dans un fichier que le terminal peut lire. Les pages du wiki arrivent donc jusqu'à nos robots, qui peuvent tourner à blanc avec de vraies pages.

## 2027-01-02 — Quatre-vingt-six artistes connus arrivent

**Branche** : `fix/la-chanson-nest-pas-lartiste` (#342).

**Demandé** par Rudy : ajouter les artistes connus qui n'ont pas de page, même en pause, « on sait jamais, ils peuvent toujours faire un comeback ».

**Qui** : 81 groupes et 5 solistes. Les légendes (SUPER JUNIOR, TVXQ!, Girls' Generation, 2NE1, KARA, SHINHWA, god…), ceux d'hier (GOT7, WINNER, INFINITE, EXID, GFRIEND, LOONA, IZ\*ONE…), ceux d'aujourd'hui qui manquaient (NiziU, The Rose, ONEWE, LUCY, TNX, DRIPPIN, CSR…), et PSY, Jessi, Rain, AleXa, Holland. Chuu, Lee Chaeyeon, WOODZ, Yesung ou U-Know arrivent par leur groupe : le robot des solistes leur fait une page.

**Comment**, pour la prochaine fois : une ligne par artiste en base, avec son nom, sa date de débuts, sa page sur le wiki, son nom coréen et sa chaîne YouTube. Le passage de 12 h 28 y met les membres, l'agence, les fans et les comptes ; les autres, les images, les clips et les disques.

**Contrôlé** : 76 chaînes YouTube, 78 pages Apple Music, 79 pages Spotify et 64 pages Deezer ouvertes une par une, et comparées aux titres qu'on connaît. Une dizaine étaient celles d'un homonyme : god menait à un groupe de metal, IZ\*ONE à « IZ », INFINITE à un rappeur.

| Erreur                                                                                            | Cause                                                                                                                                        | Garde-fou                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ONEWE a chanté « Dreamcatcher » à la télé, et le passage était sur la page du groupe Dreamcatcher | On cherchait nos artistes dans tout le titre de la vidéo, chanson comprise. « After School », « Secret », « WINNER » sont aussi des chansons | `creditOf` retire la chanson, et le nom le plus long l'emporte (« SECRET NUMBER » n'est pas Secret). Rejoué sur 1 409 titres : aucun bon passage perdu. Tests |
| PSY n'aurait jamais eu de portrait                                                                | On demandait à Wikidata les membres de l'artiste, jamais l'artiste lui-même                                                                  | La question compte aussi l'artiste                                                                                                                            |
| 480 nouveaux membres auraient attendu leur portrait une semaine                                   | Quatre-vingts par jour, l'un après l'autre                                                                                                   | Deux à la fois, le plus que Wikimedia accepte, tant qu'il reste du temps. Test                                                                                |

**Base** : migration 0114 appliquée, avec l'accord de Rudy. `profiles` ne garde que ce qui est public.

## 2027-01-02 — Un cœur dit qui l'on suit

**Branche** : `fix/coeurs-nommes` (#340).

- Pour qui écoute la page Groupes, 232 boutons s'appelaient « Suivre ». Chacun dit maintenant qui : « Suivre aespa », activé ou non.
- `FollowButton` : quatre aspects nommés (`look`), au lieu de cinq options à combiner. L'un d'eux ne servait plus nulle part.

| Erreur                                        | Cause                                                        | Garde-fou                                                                                                                                                                   |
| --------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Le compte des tests en ligne suit 133 groupes | À chaque passage, le test en suivait un nouveau et repartait | Il presse un cœur, le remet aussitôt comme il l'a trouvé, recharge la page et vérifie. Essayé dix fois avec un compte de la copie locale : autant de groupes avant qu'après |

## 2027-01-02 — Une base débordée ne fait plus tomber la page

**Branche** : `fix/base-debordee` (#339).

Lu dans le journal des erreurs du serveur : deux pages tombées en dix jours, l'accueil et la recherche, à la même minute.

| Erreur                                                                                   | Cause                                                                                                                                                                      | Garde-fou                                                                                                                                         |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| « Un problème est survenu » à la place de l'accueil                                      | Nos tests et une mise en ligne interrogeaient la base en même temps, 2 000 questions à la minute. Elle abandonne une lecture après trois secondes, et la page tombait avec | `steadyFetch` : une lecture abandonnée est reposée une fois, jamais une écriture. Contrat `server-clients`                                        |
| Google pouvait parcourir 18 000 pages « Connexion » et « S'inscrire », pour 9 000 vraies | Chaque page y mène avec l'adresse où revenir, et rien ne lui disait de les laisser                                                                                         | `robots.txt` les écarte, avec les mois et les filtres du calendrier, qui n'ont pas de fin. X et Discord gardent le droit d'en lire la carte. Test |

**Vérifié** : les 18 801 liens internes de toutes les pages, ouverts un par un sur la copie locale. Aucun mort.

## 2027-01-02 — Des liens à la taille du doigt

**Branche** : `fix/doigts-et-lecteurs-decran` (#338).

Les 33 sortes de pages passées au contrôle d'accessibilité, règles de confort comprises, sur téléphone et sur ordinateur. La CI n'en vérifie que huit, et sans ces règles-là.

- **Comebacks du mois** : le titre et l'artiste, deux liens l'un sur l'autre, faisaient 20 et 15 px de haut. 24 px chacun, et la ligne n'a pas grandi.
- **Préférences de notification** : grisées deux fois tant que les notifications sont éteintes, elles ne se lisaient plus.
- **Pour qui écoute la page** : la colonne « Mes groupes » a un nom, les jours d'un mois sont des titres de second niveau, cinq boutons « Lire MV teaser » disent chacun leur date, et le bas de page ne répète plus le menu « Autres mois ».

**Laissé tel quel** : les boutons dont le nom dit plus que le texte affiché (« LO » pour le compte de lou_paris). C'est voulu.

## 2027-01-02 — Supprimer son compte soi-même

**Branche** : `feat/supprimer-son-compte` (#337).

Il fallait écrire un e-mail, et Rudy l'aurait fait à la main. Tout en bas des réglages : « Supprimer mon compte », puis on écrit son pseudo.

- **Ce qui part** : le compte, et avec lui le profil, les groupes suivis, les rappels, les notes et les « j'aime » (la base les efface en cascade) ; les photos de profil ; la session.
- **Ce qui reste** : les comptages anonymes de visites. La sauvegarde quotidienne ne contient que le catalogue, jamais un compte.
- **Pas pour l'administration** : ce compte ouvre aussi les robots. Le bouton n'y est pas, et l'action refuse.
- La page Confidentialité le dit, dans les sept langues.

**Vérifié** sur la copie locale, comme un visiteur : compte créé, groupe suivi, mauvais nom refusé et gardé à l'écran, bon nom accepté ; plus aucune ligne en base, plus de session, connexion impossible. Un test relit les migrations : une table qui citerait un compte sans dire quoi faire de ses lignes bloquerait la suppression.

## 2027-01-02 — Le titre d'une page dit ce qu'elle montre

**Branche** : `fix/minuteries-du-serveur` (#336).

Même relecture des 9 099 pages : 1 011 titres servaient à plusieurs d'entre elles. Dans des onglets, des favoris ou chez Google, impossible de savoir laquelle ouvrir. Il en reste 70, presque toutes des vidéos jumelles du même jour.

| Erreur                                                                                                                                           | Cause                                                                                                      | Garde-fou                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| « Motto — ITZY » pour le clip et pour le comeback ; « Superstar — A2O SOUL » pour le single et pour l'EP ; trois « Yujin — profil et programme » | Le titre ne donnait que le nom                                                                             | « Motto — ITZY · Clip », « Superstar — A2O SOUL · EP », « Yujin (Kep1er) », « Music Core · 13 juin 2026 ». Contrat `page-metadata` |
| Une performance se disait « Clip », sur sa page comme sur sa carte de partage                                                                    | Le mot était écrit en dur                                                                                  | `videoLabel` : « Performance », « Vidéo spéciale », « HAERIN ver. ». Tests                                                         |
| « CRAZY -Japanese ver.- » s'appelait « Autre version » sous le clip                                                                              | Le nom se lisait dans le titre de YouTube, pas dans le nôtre                                               | `versionLabel` lit les deux. Test                                                                                                  |
| Trois vidéos de coulisses parmi les versions d'un clip : deux BANGTAN BOMB, une réaction de NCT 127                                              | « Reaction_ » : un trait de soulignement compte comme une lettre. Et la série n'était pas connue du filtre | Les deux corrigés, avec leurs titres en test. Masquées en base                                                                     |

## 2027-01-02 — Le serveur oublie une page une fois servie

**Branche** : `fix/minuteries-du-serveur` (#336).

Trouvé en relisant d'un trait les 9 099 pages du site, sur la copie locale : le serveur s'est arrêté, faute de mémoire.

| Erreur                                                                                                                                                           | Cause                                                                                                                                                                                                                                                                                                                                                                     | Garde-fou                                                                                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chaque page de clip, de comeback ou d'artiste laissait jusqu'à un mégaoctet dans la mémoire du serveur, sans jamais le rendre : 1,9 Go une fois le site parcouru | Les clients Supabase du serveur étaient créés comme dans un navigateur, avec une minuterie de trente secondes pour renouveler une session qui n'existe pas. Rien ne l'arrête, et elle retient tout ce que la page a lu. Un oubli du premier jour, sans effet tant que seuls les robots s'en servaient ; les pages en créent six chacune depuis le 24 décembre (`58f79e8`) | `createStatelessClient`, seul endroit où le serveur crée un client. Contrat `server-clients` : aucune minuterie après sa création, et pas d'autre `createClient` |

**Mesuré** : après 1 350 pages, la mémoire gardée passe de 780 Mo à 88 Mo, et elle ne monte plus.

**En ligne** : rien ne dit qu'un visiteur ait vu la panne. Vercel remplace souvent ses serveurs, et un arrêt faute de mémoire n'écrit rien dans notre journal des erreurs.

## 2027-01-02 — La fiche d'un membre dit qui il est

**Branche** : `feat/fiches-des-membres` (#335).

Sur 1 565 fiches, 1 102 n'avaient pas de vrai nom, et 1 341 aucun compte. La page de chacun sur le wiki les donne, et le robot l'ouvrait déjà pour sa date de naissance : il les lit maintenant au passage. Au premier passage, environ 700 vrais noms et 700 comptes Instagram, X ou TikTok de plus.

- On ne fait qu'ajouter : ce qui est déjà là ne bouge pas.
- Seulement pour qui est encore dans son groupe. Qui a quitté le métier est laissé tranquille.
- La recherche y gagne : « Yu Jimin » trouve Karina.
- Le robot attend TikTok et SoundCloud une minute au plus par passage : la suite reste pour le lendemain.

**Vérifié** : la lecture, sur les 1 523 pages du wiki, avant d'écrire : 1 427 vrais noms, douze refusés pour un tiret long (corrigé), aucun faux.

## 2027-01-02 — Un comeback dans son agenda, et une seule horloge

**Branche** : `feat/ajouter-a-lagenda` (#334).

- **« Ajouter à l'agenda »** sur la page d'un comeback à venir, sans compte : `/comeback/…/calendar.ics`, une seule date. Un iPhone propose tout de suite de l'ajouter. L'abonnement à tous ses groupes reste dans les réglages.
- **Noms officiels** : seize groupes s'écrivaient à notre façon au milieu des autres. « Blackpink », « Seventeen », « Le Sserafim » deviennent BLACKPINK, SEVENTEEN, LE SSERAFIM, comme aespa ou BABYMONSTER l'étaient déjà. Corrigé en base.

| Erreur                                                                          | Cause                                                                                              | Garde-fou                                                                                               |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Un compte réglé sur Paris, ouvert à Tokyo, lisait « 4 janvier, 0:30 » pour le 5 | La date suivait les réglages, l'heure suivait l'appareil (`LocalTime`, calculé dans le navigateur) | `dateAndTime` et `timeOfDay`, même horloge pour les deux ; `LocalTime` supprimé. Contrat `visitor-time` |
| À Tokyo et à Séoul : « 18:00 chez toi (18:00 KST) »                             | L'heure était toujours dite deux fois                                                              | Une seule quand c'est la même. Même contrat                                                             |
| Un tiret à la place de l'heure, le temps que la page réponde                    | Le serveur laissait le navigateur la calculer                                                      | Il connaît l'heure du visiteur depuis le lot « où l'on en était » : il l'écrit lui-même                 |

## 2027-01-02 — Les boutons Instagram, X, TikTok et YouTube mènent au bon compte

**Branche** : `feat/liens-officiels` (#333).

**Comment** : les mêmes 508 fiches du wiki, comparées cette fois aux liens de nos pages. Une quarantaine de comptes ouverts un par un dans un navigateur, comme un visiteur.

| Erreur                                                                                                                                                        | Cause                                                                                                        | Garde-fou                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Le bouton YouTube de TXT menait à « T.X.T. », un groupe de rock de 1985. Ceux de BTS et TWICE, à leur chaîne japonaise                                        | MusicBrainz donne plusieurs chaînes, et on gardait la première                                               | `own-links.ts` : un lien vers une chaîne que nous ne lisons pas cède la place à celle que nous lisons. Test                                     |
| X : THE BOYZ menait à un compte de fan ; TikTok : GIRLSET, au compte d'un chat. i-dle, fromis_9, iKON, ONF, OH MY GIRL, TAEMIN, NOWZ : des comptes abandonnés | Un artiste change de comptes avec son agence, et l'ancien nom est libre. Nos liens n'étaient lus qu'une fois | `group_status` les relit chaque jour ; un changement d'agence les remplace. Tests. Les 38 d'aujourd'hui sont corrigés, chacun ouvert et vérifié |
| L'Instagram de TWICE, le X d'ILLIT, STAYC, Kep1er, XLOV et d'une douzaine d'autres étaient les comptes japonais                                               | Même cause : le premier venu                                                                                 | Le compte international d'abord, le japonais s'il est seul. Test                                                                                |
| 451 comptes manquaient : 129 TikTok, 94 X, 81 Weverse, 46 YouTube…                                                                                            | MusicBrainz ne les connaît pas                                                                               | Même passage. TikTok et SoundCloud disent si le compte existe : sinon, pas d'ajout                                                              |
| La nouvelle chaîne de VIVIZ et celle de DRIPPIN n'étaient pas lues : leurs prochains clips auraient manqué                                                    | Seuls les solistes recevaient la chaîne de leurs liens                                                       | `own-channels.ts`, groupes compris. Test                                                                                                        |

**Pas contrôlé** : les comptes Instagram, X, Facebook et Weverse ajoutés par le robot. On croit le wiki, qui dit comme nous 96 fois sur 100.

## 2027-01-02 — L'agence, le fandom et les débuts suivent le wiki

**Branche** : `fix/agences-et-fandoms` (#332).

**Comment** : en dessinant la carte de partage d'IVE, « Starship Entertainment · International: » s'est vu. Les 508 fiches du wiki ont alors été comparées aux nôtres, d'un coup.

| Erreur                                                                                                                   | Cause                                                                                                   | Garde-fou                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 98 agences fausses : THE BOYZ, VIVIZ, Kep1er ou Xiumin avec celle qu'ils ont quittée ; IU, Jennie ou Taeyeon sans aucune | L'agence n'était lue que le jour de l'ajout d'un artiste                                                | `group_status` la relit chaque jour, solistes compris. Tests sur les vraies fiches                                              |
| « Starship Entertainment · International: », « 143 EntertainmentB Zone Group », « BPM Entertainment (2024-2026) »        | Les pays et les dates de la fiche étaient pris pour des noms, et deux noms sur deux lignes se collaient | Un seul lecteur, `kpop-wiki/profile.ts`, pour les trois robots. Contrôle « Agences mal lues » élargi                            |
| 93 noms de fandom manquants, et aucun n'était montré nulle part                                                          | Même cause ; et la page ne lisait pas la colonne                                                        | Même passage. Affiché sous le nom d'un groupe, et dans la fiche d'un soliste                                                    |
| Le calendrier fêtait THE BOYZ le 31 décembre, NewJeans le 1er août, Red Velvet le 27 juillet, Highlight le 14 octobre    | Des dates entrées à la main en mai ; une date plausible ne se remarque pas                              | Contrôle « Dates de débuts différentes sur Kpop Wiki », chaque jour. Les quatre sont corrigées, chacune vérifiée dans la presse |

**Règles** : le distributeur japonais ou américain n'est montré que s'il est seul ; un groupe séparé garde sa dernière agence ; une fiche illisible n'efface rien ; un jour d'écart sur les débuts n'est pas une erreur (ONF fête le 2 août, le wiki dit le 3).

**Au passage** : la carte de partage est en JPEG, dix fois plus légère. En PNG elle pesait 800 Ko, et WhatsApp ne montre pas une image de plus de 600.

## 2027-01-02 — Un lien partagé montre la photo, et mène à la bonne page

**Branche** : `feat/cartes-de-partage` (#331).

**Pourquoi** : sur X, Discord ou KakaoTalk, un lien KStage n'était que du texte sur un fond sombre. La carte porte maintenant la photo de l'artiste ou la vignette du clip, le titre en gros, l'agence ou le prochain comeback.

- **Une seule carte**, `src/lib/share-card.tsx`, pour les six sortes de pages. Le titre prend la plus grande taille où aucun mot n'est coupé. Une photo qui n'arrive pas laisse la carte en texte.
- **Une photo libre** porte son auteur et sa licence, sur l'image même.
- **Polices** : Bricolage Grotesque et Geist, celles du site, dans `assets/fonts` avec leur licence (OFL). Le coréen et le japonais viennent de Google Fonts, comme avant.
- **Gardée une heure** par Vercel : un lien collé dans un salon est ouvert par des centaines de robots d'un coup.

| Erreur                                                                                                                    | Cause                                                                            | Garde-fou                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Partager une émission, le calendrier, les concerts d'un pays : la carte disait « KStage », et Facebook menait à l'accueil | Le layout donnait le titre et l'adresse de l'accueil, et chaque page en héritait | Le layout dit « l'adresse de cette page », une fois pour toutes ; contrat `page-metadata`           |
| La page Émissions n'avait pas d'image du tout                                                                             | Une page qui déclare son propre `openGraph` perd celui du layout, image comprise | Même contrat : aucune page n'en déclare                                                             |
| Au clavier japonais ou coréen, Entrée lançait la recherche au moment de valider le mot                                    | La touche était lue à la main ; or Entrée sert d'abord à valider le mot          | Un vrai formulaire : le navigateur sait distinguer les deux. Test, et essai dans un vrai navigateur |
| Sur téléphone, « Rechercher » ne faisait rien et le clavier cachait les résultats                                         | Aucun des quatre champs de recherche n'était dans un formulaire                  | `hideKeyboard`, sur les trois pages. Test                                                           |

**Au passage** : la recherche de l'en-tête marche avant même que la page soit prête. La page Groupes a sa description pour Google.

## 2027-01-02 — L'appli installée s'ouvre sans réseau

**Branche** : `feat/sans-reseau` (#330).

**Pourquoi** : dans le métro, l'appli installée s'ouvrait sur la page d'erreur du navigateur, sans même un bouton retour sur iPhone.

- **L'accueil et le calendrier** sont gardés à chaque ouverture (au plus toutes les trois heures) avec les fichiers qu'ils chargent, 1,7 Mo en tout. Sans réseau, ou avec un réseau qui ne répond pas en huit secondes, `sw.js` rend la page gardée, et un bandeau dit de quand elle date. Le réseau revenu, elle se met à jour.
- **Les autres pages** disent « Pas de réseau », dans les sept langues, et s'ouvrent d'elles-mêmes quand il revient (`public/offline.html`, une page seule : rien d'autre ne répond à ce moment-là).
- **En ligne, rien ne change** : le réseau passe toujours d'abord. Seule l'appli installée garde des pages.
- **Compte** : se déconnecter, ou changer de compte, efface les pages gardées tout de suite.
- **Images** : une image qui n'arrive pas laisse sa case vide, au lieu d'une icône cassée. Partout, même en ligne.

**Vérifié** : un parcours dans un vrai navigateur (installer, couper le réseau, rouvrir, changer de page, le rétablir), et `sw.js` joué avec un réseau de papier (contrat `saved-pages`) : panne, 503, changement de compte.

**Pas contrôlé** : sur un vrai iPhone.

## 2027-01-02 — Le site n'oublie plus où l'on en était, et répond quatre fois plus vite

**Branche** : `fix/ou-on-en-etait` (#329).

**Comment** : sur la copie locale, chaque liste a été descendue, ouverte, puis retrouvée par le bouton retour ; chaque formulaire a été envoyé réseau coupé ; chaque recherche, tapée vite. Et le calendrier, passé au profileur, à la vitesse d'un téléphone.

| Erreur                                                                                                                                                                 | Cause                                                                                                                             | Garde-fou                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Le calendrier bloquait un téléphone deux secondes et demie à l'ouverture                                                                                               | Un format de date fabriqué à chaque date lue : 45 µs au lieu de 1, des milliers de fois. Et le mois entier se dessinait cinq fois | `i18n/formats.ts` les garde ; contrat `fast-screens`                                                                |
| Revenir d'un groupe ramenait tout en bas des 500 groupes, sans la recherche tapée. Pareil pour les clips, les concerts, les émissions, les pages de groupe             | La liste repartait de ses 24 premières tuiles ; le navigateur, qui cherchait l'ancienne hauteur, descendait jusqu'au bout         | `useKeptState`, par étape de l'historique. Tests, et un parcours dans un vrai navigateur                            |
| Mars, filtre Concert : ouvrir un concert et revenir montrait janvier, sans filtre                                                                                      | Le mois était dans l'adresse, mais personne ne l'y relisait                                                                       | Le mois, le jour et les types se lisent dans l'adresse. Test et parcours                                            |
| « Rien ce mois-ci », le temps que le mois arrive, et pour toujours sans réseau                                                                                         | Un mois pas encore chargé passait pour un mois vide                                                                               | Trois états : chargement, échec avec « Réessayer », vide. Test                                                      |
| Une émission au programme inconnu menait au calendrier, d'où l'on venait : toucher la ligne ne faisait rien                                                            | Le lien datait d'avant la page des émissions                                                                                      | Elle mène à l'émission. Contrat `slot-links`                                                                        |
| Recherche de l'en-tête : la liste se rouvrait par-dessus la page qu'on venait d'ouvrir. Page Recherche : un clic rapide sur un groupe ramenait à la recherche          | La réponse, ou la frappe en attente, arrivait après le clic                                                                       | Un clic ou Entrée met fin à l'attente. Tests                                                                        |
| Chercher « ive » dans l'en-tête depuis la page Recherche : les résultats changeaient, pas le champ. Au retour d'un résultat, la page remontait et le clavier s'ouvrait | Le champ ne lisait l'adresse qu'une fois, et prenait la main à chaque arrivée                                                     | Il suit l'adresse, et ne prend la main que vide. Tests                                                              |
| Réseau coupé : connexion, pseudo, photo, bias, message, tout menait à l'écran « Quelque chose a planté », et la saisie était perdue                                    | Une action du serveur sans réseau lève une erreur, et React remplace la page                                                      | `reachable` répond toujours. Contrat `reachable-actions`                                                            |
| Pseudo déjà pris, commentaire refusé, mauvais code : tout était à retaper                                                                                              | React vide un formulaire après chaque envoi, même refusé                                                                          | `useServerForm`, pour tous les formulaires. Tests                                                                   |
| Première visite : la page partait à l'heure de Séoul, puis se redemandait tout entière                                                                                 | Le serveur ne savait pas l'heure du visiteur                                                                                      | Il la déduit de son adresse (Vercel), sauf pour Google. La page n'est redemandée que si l'heure était fausse. Tests |
| Chercher « hyunjin dang » ou « seulgi tilt » ne trouvait rien                                                                                                          | Le solo d'un membre est rangé sous « Hyunjin – Dang » : les mots cherchés doivent se suivre                                       | Seconde lecture, mots séparés, quand la première ne trouve rien. Test                                               |
| n Moi, qui débute le 14 janvier, n'a ni date ni membres                                                                                                                | Ajouté avant ses débuts : sans date ni membre, rien ne prouvait que la page du wiki était la sienne                               | Son nom coréen suffit alors (`isSameGroup`). Test                                                                   |

**Mesuré**, sur un téléphone simulé : blocage à l'ouverture du calendrier de 2 500 ms à 150, page deux fois plus légère (805 Ko à 436). Sur le serveur, le calendrier se calcule en 23 ms au lieu de 132, les concerts en 40 au lieu de 123.

**Ajouté** : « Aujourd'hui » dans le calendrier, dès qu'on a changé de mois ; « Tout afficher » quand les filtres cachent tout ; le code reçu par e-mail, que l'iPhone propose, remplit les six cases d'un coup ; « Independent » se lit « Sans agence » ; les anniversaires se reconnaissent dans le résumé du jour et l'agenda (« 🎂 Karina (aespa) — 27 ») ; les titres des OST (« Little Garden ») et les versions d'une soliste (« IU ver. ») sont rangés.

**Écarté** : enlever les écrans d'attente au premier chargement. Mesuré : 30 à 130 ms gagnées, contre une page blanche plus longue.

**Pas contrôlé** : le code proposé par un vrai iPhone ; l'heure déduite de l'adresse, qui n'existe qu'en ligne.

## 2027-01-02 — Le parcours d'un nouveau visiteur, essayé de bout en bout

**Branche** : `fix/premier-contact` (#328). Migrations **0113** (avant la mise en ligne) et **0114** (après).

**Comment** : le site tourne maintenant en entier sur une copie locale, avec la vraie base du catalogue, un vrai service de comptes et une boîte aux lettres d'essai. Inscription, code, réglages, photo, mot de passe oublié, bias, agenda, administration : tout ce qui demande un compte a été essayé pour la première fois. Ce parcours marche. Ce qu'il a montré :

| Erreur                                                                                                                             | Cause                                                                                                                | Garde-fou                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Choix du bias : « blackpink » ne trouvait aucune des quatre, « bts » aucun des sept                                                | Une soliste a sa fiche principale chez elle, plus chez son groupe, depuis qu'elle a sa page                          | `biasChoices` lit ses groupes sur ses autres fiches ; test                                                             |
| « skz », « 방탄소년단 » ou « straykids » répondaient dans l'en-tête, mais pas au choix des groupes, page Groupes, calendrier, bias | Cinq recherches de nom, chacune avec sa règle                                                                        | Une seule, `findByName`. Contrat `artist-search`                                                                       |
| TWICE, quatrième groupe le plus suivi, 194e de l'annuaire et absent des trente premiers du choix des groupes                       | Un an sans sortie faisait passer derrière tous les autres ; et le choix des groupes classait par nombre d'événements | `byFame`, pour les deux écrans ; test                                                                                  |
| Le fuseau et la langue de chaque compte se lisaient avec la clé publique du site                                                   | Des réglages ajoutés à `profiles`, table publique                                                                    | Table `account_settings`, chacun sa ligne. Contrat `public-profiles`. `role` et `tier`, jamais utilisés, partent aussi |
| « À ton heure » : les rappels comptaient les jours à Séoul pour cinq comptes sur six                                               | Le fuseau n'était noté qu'en enregistrant le formulaire des réglages                                                 | L'heure de l'appareil est notée à la visite ; « Automatique » dans les réglages. Test `readersOf`                      |
| L'écran « Ne rate aucune sortie » se redessinait au chargement                                                                     | Il croyait ne jamais être dessiné par le serveur. C'est le cas de qui suivait des groupes avant de s'inscrire        | Test qui compare le serveur et le navigateur                                                                           |
| « Ensuite : 3 février, un anniversaire », à douze jours d'un concert ; « 0 à venir » au-dessus de neuf dates                       | Les concerts étaient écartés en bloc, pour qu'une tournée de 26 dates ne noie pas le reste                           | La prochaine date de chaque tournée ; le compte suit le calendrier. Tests                                              |

**Ajouté** : les concerts **de son pays** dans le résumé du jour et dans l'agenda du téléphone, réglables dans les notifications. Le pays se déduit du fuseau, rien de plus n'est gardé. Depuis Paris : aespa et TXT à Paris, ATEEZ à Lyon.

**Aussi** : un clip signé en coréen (« 정한X조슈아 ») nomme ses chanteurs ; se connecter depuis les réglages y ramène ; les abonnés se lisent au même endroit pour les deux envois, et en entier (`loadReaders`).

**Pas contrôlé** : une notification réellement reçue sur un téléphone.

## 2027-01-02 — Les grandes tables, lues en entier

**Branche** : `fix/liens-a-son-nom` (#327).

| Erreur                                                                                                                                                      | Cause                                                              | Garde-fou                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Le robot des débuts allait cesser de trouver des débuts dans deux ou trois semaines : 942 candidats en base, lus d'un bloc, et Supabase n'en rend que mille | Une lecture sans pages, sur une table qui grandit                  | `fetchAllRows`. Les chaînes YouTube (693) aussi, lues à six endroits : un seul, `loadChannels`                        |
| Le plan du site et quatre robots lisaient par pages, mais sans ordre : une ligne peut alors revenir deux fois, et une autre manquer. Aucun cas relevé       | Chacun avait sa boucle, d'avant la règle écrite dans `paginate.ts` | Contrat `pages` : aucune lecture par pages sans ordre. Le plan du site garde celui de la veille si une lecture échoue |

**Aussi** : un lien YouTube n'est posé que si la chaîne porte le nom de l'artiste. Celle de LOONA n'a que Heejin comme lectrice chez nous, et celle d'INB100, que Chen.

## 2027-01-02 — Les solistes connus d'abord, et l'icône YouTube de Rosé

**Branche** : `feat/solistes-connus` (#326).

- **Classement** : 131 solistes sur 217 n'ont pas de chaîne à eux. Jung Kook, V, Nayeon ou Baekhyun fermaient donc la liste « Populaires », après des inconnus. Chacun a maintenant au moins sa part de la chaîne de son groupe : un septième de BTS, un neuvième de TWICE (`fansForRanking`). Relu sur les 449 artistes : BLACKPINK, BTS, IU, Jackson Wang, G-Dragon… Vaut aussi pour la recherche, l'accueil et l'ordre de passage des robots. Les groupes « discrets » se décident toujours sur leur propre chaîne.
- **Lien YouTube** : 161 pages n'en avaient pas, Rosé, DAY6 ou Kep1er compris, alors que le robot lit leur chaîne. MusicBrainz, d'où viennent les liens, ne la connaît pas. Le robot la pose lui-même (`linkOwnPages`).
- **Chaînes ajoutées** : celles de Jennie (18,8 millions, on n'avait que sa chaîne VEVO), de Baekhyun et de Taeyong.

## 2027-01-02 — À qui est une chaîne YouTube : une seule règle

**Branche** : `fix/une-seule-regle` (#325).

La même erreur a été corrigée deux fois : le 31 décembre pour les bandeaux, le 2 janvier pour les abonnés. La règle « une chaîne lue par plusieurs artistes est celle d'un label » était écrite à trois endroits. Elle n'est plus qu'à un seul, `sources/owners.ts` : abonnés, bandeaux, et reconnaissance d'un artiste vu à la télé. Elle regarde les membres, pas seulement si l'artiste est seul : la chaîne de Dreamcatcher reste à Dreamcatcher, même avec UAU, et un label qui n'a qu'un groupe chez nous reste un label.

**Chaînes ajoutées** : EXO, Hearts2Hearts, WayV, DAY6, CRAVITY, KiiiKiii n'avaient que celle de leur label, donc zéro abonné. Leur page officielle est reliée.

## 2027-01-02 — La recherche comprend « concert tokyo »

**Branche** : `feat/recherche-par-sorte` (#324), puis #325 pour les mots de liaison (« stray kids world tour 2027 »).

- **Ce qu'on veut voir** : « aespa concert », « concert japon », « twice comeback », « newjeans mv ». Ces mots ne sont dans aucun titre : la recherche ne montrait que le groupe, ou rien. Elle donne maintenant les dates, les sorties ou les clips (`askedKind`), les pays compris, dans les sept langues. Une chanson qui porte ce mot (« Golden Ticket ») reste trouvée.
- **Deux lettres** : « gd » trouvait aussi KANG DANIEL et Jang Dae Hyeon. Deux lettres se lisent au début d'un nom (`holds`).
- **Liste déroulante** : chaque clip dit son artiste, comme les sorties.
- **Page introuvable** : `/groups/red-velvet` n'existe pas, c'est `redvelvet`. La page propose de chercher les mots de l'adresse. Celle des clips, qui disait la même chose autrement, est partie.
- **Pays** : la liste des codes était relue à chaque appel hors d'une page (`cache` de React n'y fait rien). Lue une fois.

## 2027-01-02 — Un robot ne perd plus tout pour une page lente

**Branche** : `fix/robots-patients` (#323).

| Erreur                                                                                                         | Cause                                                                                                                                                                                                                   | Garde-fou                                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Le premier passage du robot des sorties, à 2 h 58, n'a rien fait entrer : « operation aborted due to timeout » | Une page du wiki, sur une quarantaine, a dépassé vingt secondes. Aucun second essai, et l'erreur emportait les pages déjà lues. Le reste du code avait la même fragilité : Wikipédia, Kpop Official, les grilles, Apple | `patientFetch` : trois essais, la page lue en entier, et un site en panne ne mange pas tout le passage. Le wiki rend ce qu'il a déjà lu. Tests sur une page lente, coupée, refusée ; le contrat `robots` interdit un `fetch` direct dans les robots qui lisent des pages |

**Horaire** : le passage de nuit du robot des sorties va de 2 h à 4 h, après celui des solistes : une page créée ce soir a ses disques ce soir.

## 2027-01-02 — BLACKPINK, BTS et Stray Kids absents de l'accueil

**Branche** : `fix/les-plus-connus` (#322).

**Trouvé** en cherchant « rize » : la recherche proposait Rie avant RIIZE.

| Erreur                                                                                                                                                                                                                                          | Cause                                                                                                                                                                                                                                                                                      | Garde-fou                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Depuis le 30 décembre, 53 groupes, dont les plus grands, passaient derniers partout où les plus suivis viennent d'abord : accueil d'un nouveau visiteur, page Groupes, recherche, ordre de passage des robots. StelLive en était devenu discret | Une chaîne YouTube partagée par plusieurs artistes est prise pour celle d'un label, et ne compte pas. Ce jour-là, les solistes ont été reliés à la chaîne de leur groupe (`636e859`) : celle de BLACKPINK est devenue « partagée » avec Jisoo et Lisa, et ses 102 millions d'abonnés, zéro | Partagée avec ses seuls membres, elle est au groupe (`fansByGroup`). Un test part des chaînes et lit l'accueil. Contrôle quotidien `groups_without_fans` : un groupe vu à la télé sans nombre d'abonnés se voit dans `/admin/robots` |

## 2027-01-02 — Un clip dit qui le chante

**Branche** : `feat/clips-signes` (#321).

« Love Riot — aespa », « TILT — Red Velvet » : ce sont des clips de Giselle, d'Irene et Seulgi. Les sorties nommaient déjà le membre, pas les clips. 61 concernés, dont 42 clips principaux.

- **En base** : `events.singers` (migration 0112), « Giselle », « Irene & Seulgi ». Le robot des clips la tient à jour chaque jour, pour tout le catalogue, à partir des membres de chaque groupe (`clipSingers`).
- **À l'écran** : accueil, clips, page du groupe, recherche, page du clip et son image de partage, agenda, notifications. Un seul passage, `artistOf` ; le type oblige chaque lecture à demander la colonne.
- **Prudence** : une liste dont un nom nous échappe reste au groupe, une version (« HANNI ver. ») et un remix aussi.

**Vérification** : la règle essayée sur les 4 512 clips des groupes, les 61 noms relus un par un.

## 2027-01-02 — Un français qui s'écrit comme il se dit

**Branche** : `fix/francais-naturel` (#318).

- **Élision** : « Les clips de ALLDAY PROJECT », « Les membres de IVE ». Le nom arrive dans un trou de la phrase, et « de » ne voyait pas la voyelle. `translate.ts` écrit « d’IVE », sauf devant ce qui se dit « oua » (ONEUS, ONE PACT) ou « yeu » (Yeonjun). Test.
- **ESLint 10 attend** : `eslint-plugin-jsx-a11y` le refuse. Dependabot ne le propose plus (#268 fermée) ; jsdom 31 est passé (#267).

## 2027-01-02 — La recherche trouve les comebacks

**Branche** : `fix/recherche-comebacks` (#317).

| Erreur                                                                        | Cause                                                     | Garde-fou                                                                                                     |
| ----------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| « lemonade » ne montrait que des clips, et « can't kill me », de Bailey, rien | Les événements de plus de trente jours n'étaient plus lus | Les sorties ont leur bloc et leur onglet, « Comebacks », sans limite d'âge. Test avec une sortie de 310 jours |
| « can't » ne trouvait pas « CAN’T »                                           | Deux apostrophes différentes                              | Une apostrophe vaut toutes les autres (`sanitizeIlike`), pour les clips et les événements aussi. Test         |

## 2027-01-02 — De chaque disque à sa page

**Branche** : `feat/vers-les-comebacks` (#313).

- **Discographie** : un disque qui a sa page comeback y mène (titres, teasers, clips, passages, victoires). Jusqu'ici, passée la date, plus rien n'y conduisait depuis la page de l'artiste. Rapprochement au titre, à trois jours près : « Superstar » le single et « Superstar » l'EP ont chacun la leur (`discs/comebacks`, testé).
- **« Mes groupes » sur `/comebacks/[mois]`** (#320), comme sur les concerts : la liste d'un mois est passée d'une vingtaine de sorties à une soixantaine. Solistes de mes groupes compris.
- **Pages `/comebacks/[mois]`** : chaque ligne dit Single, EP ou Album. Avec les singles surprises, un grand retour se perdait dans la liste.
- **Affiche** (#319) : sans clip ni teaser, la page du solo d'un membre montre son portrait, et plus la photo du groupe. L'image se charge tout de suite : elle attendait comme une image de bas de page.
- **Membres au nom sans parenthèse** (#316) : « Slow It Down » de Felix, « Echoes Between Us » de Renjun, « Thursday » de Hendery, « Legend » de Xiaoting… treize sorties de 2026 restaient dehors, le wiki ne disant pas de quel groupe ils sont. Le robot des membres retient leur page (`members.wiki_page`, migration 0111).
- **Un clip et son disque de même titre** (#316) tiennent sur une ligne de `/comebacks/[mois]` jusqu'à dix jours d'écart : « ICONIC BY MISTAKE » et « SODA SODA » y étaient deux fois. Le titre passe avant le jour (`isSameSong`). 22 cas en 2026.
- **Sorties en solo** (#315) : « Dang » de Hyunjin est rangé chez Stray Kids, faute de page solo ; la page de Hyunjin n'en disait rien. Elle le montre, et la page comeback mène à lui plutôt qu'au groupe. Une trentaine de membres concernés en 2026.
- **Titres** (#315) : sur téléphone, « Comebacks K-pop » était coupé à « K- ». Le mot reste entier (`Unbroken`).
- **Une chanson à plusieurs** (#314) : sa page nomme tous ceux qui la chantent. Et la liste du mois écrivait « LE SSERAFIM x ILLIT x KATSEYE » deux fois de suite : Kpop Official met toute l'affiche dans le titre de chacun, et la ligne recopiait ce titre. Chacun y est sous son nom (`nameInLineup`) ; le test lit la ligne.

## 2027-01-02 — Deux sorties sur trois manquaient au calendrier

**Branche** : `feat/sorties-du-wiki` (#312).

**Trouvé** en comparant une année entière à Kpop Wiki : 316 sorties chez nous pour 2026, 560 absentes. « Deadline » de BLACKPINK, « Ode to Love » de NCT WISH, « Mono » d'i-dle, « ALL IN » d'ITZY, « On My Way » de Jihyo…

| Erreur                                                                                  | Cause                                                                                           | Garde-fou                                                                                                                                      |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Une sortie sans annonce n'entrait jamais                                                | Le robot ne prenait que l'avenir, et la moitié des pages du wiki naissent le jour même ou après | Le robot des pages comeback, qui lisait déjà toute l'année deux fois par jour, ajoute ce qui manque. Test : une page née après la sortie entre |
| La page de « Heavy Serenade », de NMIXX, montrait la chanson au lieu de l'EP            | Une chanson d'album a aussi sa page, au même jour                                               | `Infobox song` écarté. Test                                                                                                                    |
| Une chanson à plusieurs tenait une ligne par artiste : trois pour « ICONIC BY MISTAKE » | Une collaboration est rangée chez chacun                                                        | Une ligne, tous les noms : calendrier, page du mois, agenda du téléphone. Le test lit l'écran                                                  |
| L'album et son clip faisaient deux notifications                                        | Deux événements le même jour                                                                    | Un comeback, un message : le clip, ou l'album si les clips sont coupés. Test                                                                   |
| « Ace (VAV) » passait pour A.C.E. Aucune donnée fausse en base                          | Un groupe sans groupe d'origine passait pour un soliste dont on ignore le groupe                | `isSolo`. Test                                                                                                                                 |

**Vérification** : le vrai code essayé sur les 1 888 pages de 2026 et 2027 : 560 à ajouter, relues une par une ; 232 déclinaisons et 112 chansons d'album écartées ; deux seulement à moins de quatre jours d'une des nôtres, et ce sont bien deux autres sorties. Le mois le plus chargé passe de 374 à 420 événements, loin du plafond de mille.

**Décisions** : un seul robot lit les sorties du wiki, au lieu de deux ; `kpop_wiki` quitte la surveillance. Le solo d'un membre sans page est chez son groupe, sous son nom.

## 2027-01-02 — Le calendrier oubliait le second soir des concerts

**Branche** : `fix/calendrier-plusieurs-jours` (#308).

**Trouvé** en regardant le 2 janvier : Stray Kids jouait à Séoul ce soir-là, et la case était vide.

| Erreur                                                                                                     | Cause                                                                         | Garde-fou                                                                                                             |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Un concert n'apparaissait que le premier soir. 118 concerts sur 377 en durent plusieurs                    | Un événement n'avait qu'un jour                                               | `eventDays` : un jour par soir dans la grille, une seule ligne dans la liste. Le test lit les cases                   |
| Vu d'Europe ou d'Amérique, les concerts et les sorties sans heure du 1er du mois n'étaient dans aucun mois | La fenêtre suivait l'horloge du visiteur, mais ces dates-là se lisent à Séoul | La fenêtre couvre les deux, puis chaque événement est rangé par ses jours. Test à Tokyo, Paris, Los Angeles, Auckland |

**Vérifié en ligne** : 1–2, 16–17 et 22–24 janvier marqués ; depuis Paris, janvier contient les deux concerts du 1er.

## 2027-01-02 — Suivre un groupe, c'est aussi suivre ses membres

**Branche** : `feat/suivre-les-solistes` (#307).

**Trouvé** en suivant trois groupes sans compte. Depuis le 30 décembre, les solistes ont leur page, et leurs sorties leur appartiennent en base. Qui suivait Stray Kids ne voyait donc plus « Phone Me » ni « Know », de Lee Know.

| Erreur                                                                                                                                           | Cause                                                            | Garde-fou                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Les sorties solo avaient disparu de chez ceux qui suivent le groupe : accueil, calendrier, clips, concerts, rappels, résumé, agenda du téléphone | Les listes de « mes groupes » ne lisaient que les groupes cochés | `follows/soloists` : un groupe et ses solistes actuels. Contrat `followed-soloists` : tout fichier qui croise le suivi et des dates y passe. Il en trouvait dix |
| « 🔥 C'est sorti » pouvait partir jusqu'à seize heures avant la sortie, hors d'Asie, et la veille à Paris pour un album sans heure               | Le rappel comparait des jours, pas l'heure                       | « C'est sorti » une fois l'heure passée, sinon « Aujourd'hui » ou « Demain ». Quatre soirs de suite simulés à Tokyo, Paris, Los Angeles                         |
| Un clip surprise du soir n'était jamais annoncé                                                                                                  | 24 h de recul, pour un robot qui passe à une heure près          | 26 h. Test                                                                                                                                                      |
| « Ta semaine » ne disait rien des concerts de mes groupes                                                                                        | La liste « à venir » les exclut, pour ne pas noyer le reste      | Ceux des sept jours y sont, avec leur nombre de soirs. Le test lit l'écran                                                                                      |
| L'anniversaire de Lee Know manquait au calendrier de qui ne suit que lui                                                                         | Une personne, une ligne, rangée sous son groupe                  | La ligne dit tous ses groupes. Test                                                                                                                             |

**Aussi** : la page d'un groupe annonce les sorties de ses solistes, celle d'un membre ou d'un soliste ce que son groupe a de prévu, concerts compris.

**Décision** : suivre Stray Kids montre Lee Know, mais le cœur de Lee Know reste vide, et suivre Lee Know n'est pas suivre Stray Kids. Un ancien membre ne compte plus.

## 2027-01-02 — La recherche lit les mots ensemble, et dans tous les alphabets

**Branches** : `feat/recherche` (#306), `feat/noms-coreens` (#309).

**Trouvé** en tapant 75 recherches de fans.

| Erreur                                                                                                  | Cause                                                                         | Garde-fou                                                                                                                |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| « unknown person », l'album d'IU du surlendemain, ne donnait rien                                       | « person » est dans AMPERS&ONE : la recherche ne regardait plus que ce groupe | Les mots se lisent ensemble avant d'être lus un par un (`search/resolve`). Tests avec les vrais artistes qui se gênaient |
| « black pink » ouvrait Apink, « lee know » Mark Lee, « g dragon » Dragon Pony                           | Même cause                                                                    | Mêmes tests                                                                                                              |
| « blackpink » ne montrait aucun de ses quatre membres, « twice » cinq sur neuf                          | Un membre qui a sa page quittait la liste de son groupe                       | Test                                                                                                                     |
| « séoul » donnait Seulgi                                                                                | Une faute de frappe était supposée même quand le mot est écrit quelque part   | Elle ne l'est plus. Test                                                                                                 |
| « 카리나 », « カリナ », « エスパ » ne trouvaient personne, sur un site traduit en coréen et en japonais | Le nom d'un membre n'existait qu'en lettres latines                           | `members.other_names`, `groups.other_names`, remplis chaque jour depuis Kpop Wiki par le robot qui lisait déjà ces pages |
| « 에이비식스브랜뉴보이즈 », « 트라이비라이언걸즈 트라이앵글 » : des noms que personne ne porte          | Deux lignes de la fiche collées ensemble                                      | Une seule lecture (`kpop-wiki/names`), testée avec les vraies lignes                                                     |
| « 연준 » était chez TXT et chez Yeonjun : ses passages n'allaient à aucun des deux                      | Ajouté au groupe avant que le membre ait sa page                              | Contrôle quotidien `shared_names`, et le robot ne prend jamais un nom déjà porté                                         |

**Aussi** : 24 surnoms de fans (skz, bp, kiof…), les dates dans la recherche du haut de page, des onglets qui donnent la liste entière. La page d'un membre et celle d'un groupe disent leur nom en coréen.

**Vérification** : le vrai code essayé sur les 1 646 pages de membres du wiki : 1 553 ont au moins un nom, 6 n'en ont pas, 87 n'existent pas. Une seule mal lue (Chanelle Moon, le titre d'une vidéo citée en note), corrigée et testée.

**Base** : migrations 0109 et 0110. Autres noms de onze artistes nettoyés.

## 2027-01-02 — Plus aucune faille connue, et des robots qui s'arrêtent quand la base se tait

**Branche** : `chore/dependances` (#310).

- **`npm audit` : 11 → 0.** `cheerio` et ses 20 dépendances sont remplacés par `parse5`, 25 lignes (`scrapers/html.ts`). Ancienne et nouvelle lecture comparées sur la vraie page de Kpop Official : même résultat.
- **Lectures ratées** : `comeback-ingest`, `youtube` et `aired-lineups` ignoraient l'erreur et croyaient la base vide. Ils s'arrêtent (`throwOnError`). Test : base muette, rien n'est ajouté.

## 2027-01-02 — Le site revu comme un visiteur

**Branches** : `fix/revue-du-site` (#305), `fix/lisibilite` (#311).

**Contrôlé** : 2 318 pages ouvertes (groupes, artistes, comebacks, émissions, concerts, mois), toutes en 200, un seul titre chacune ; 1 335 images sur 1 485 ; ordinateur et téléphone, thème clair et sombre ; les sept langues sur un écran de 340 px.

| Erreur                                                                                   | Cause                                                       | Garde-fou                                                                                                    |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Le 1er janvier, Kpop Official n'a rien donné : ONF et ZEROBASEONE sans leur heure        | Le robot ne lisait que la page du mois, pas encore écrite   | Il lit d'abord la page générale. Test daté du 1er janvier                                                    |
| KOPIS a tout perdu pour une seule réponse « 400 »                                        | Aucun nouvel essai, et un journal muet                      | Deux nouveaux essais ; une fiche muette garde son concert ; l'erreur dit ce qui était demandé, jamais la clé |
| Wikipédia « en panne » chaque jour de janvier                                            | La page de l'année n'est pas écrite                         | Normal avant mars, et dit comme tel                                                                          |
| 341 liens passaient par une redirection                                                  | Des lectures oubliaient l'adresse du soliste                | Le type l'exige : un oubli ne compile plus                                                                   |
| « Clip introuvable · KStage · KStage »                                                   | Le titre ajoutait le nom du site, le gabarit aussi          | Contrat                                                                                                      |
| Un ancien membre sans photo avait celle du groupe, sans lui                              | Repli commun                                                | Son initiale. Test                                                                                           |
| Sur la bannière d'aespa, en paillettes roses, ni le nom ni l'agence ne se lisaient       | Un voile trop léger                                         | Plus sombre                                                                                                  |
| À Los Angeles, un Inkigayo du samedi soir était daté du dimanche, avec l'heure du samedi | L'heure suivait le visiteur, le jour restait celui de Séoul | Les deux suivent le visiteur                                                                                 |
| Les onglets de la recherche sortaient d'un petit écran, en français                      | Une rangée qui ne se replie pas                             | Contrat `narrow-screens`                                                                                     |

**Aussi** : la page des concerts pèse 685 Ko au lieu de 1 775, se filtre par « Mes groupes », et mène d'un clic aux dates du pays où l'on est. Le dernier clip a la même affiche partout.

## 2027-01-01 — Des bandeaux vides, morts, ou de quelqu'un d'autre

**Branche** : `fix/bandeaux`.

**Trouvé** en ouvrant la page de BIGBANG : son bandeau flottait entre deux bandes noires. Les 323 bandeaux ont alors été mesurés un par un.

| Erreur                                                                                | Cause                                                                                    | Garde-fou                                                                                                           |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Des bandes noires ou blanches chez 23 artistes : BIGBANG, FTISLAND, NOWZ, iKON, Rosé… | YouTube demande un bandeau en 16:9, et beaucoup n'en remplissent que le milieu           | On garde alors la bande du milieu, celle qu'un ordinateur montre sur YouTube. Les 23 comparés, avant et après. Test |
| Kevin, de THE BOYZ, montrait un décor de western                                      | Le bandeau venait de Kevin Kade, un homonyme. Sa chaîne avait été retirée, pas son image | Sans chaîne, pas de bandeau. Test                                                                                   |
| Une image cassée en haut de la page de VVS                                            | La chaîne a fermé, et le robot ne regardait que celles qui répondent                     | Le bandeau part avec sa chaîne. Si YouTube ne répond rien du tout, on ne touche à rien. Test                        |
| Un rectangle tout blanc chez Kim Ji Woong et NBIG                                     | Leur chaîne a un bandeau, mais vide                                                      | Une image unie ne compte pas : celle de l'artiste prend la place. Test                                              |

**Base** : 23 bandeaux recadrés, cinq retirés.

## 2027-01-01 — BIGBANG et I.O.I arrivent, et cinq oublis avec

**Branche** : `feat/bigbang-ioi`.

**Demandé** par Rudy : les deux ont gagné des émissions en 2026, et n'avaient pas de page. Posés directement en base, avec leurs membres (G-Dragon, Chung Ha et Jeon Somi reliés à la leur), leurs liens ouverts un par un, leurs 32 clips, leurs sept victoires, leurs sorties de 2026, et les cinq dernières villes de la tournée de BIGBANG, billets compris. Les robots font le reste : disques, portraits, puis une page pour les membres qui chantent seuls. Les clips viennent du vrai robot, essayé à blanc, à deux choses près : « GiiiRIP » s'appelle « FILM » sur YouTube et aurait été écarté, et onze clips remis en ligne des années plus tard ont repris la date de leur disque.

| Erreur                                                                                        | Cause                                                                                                                                                          | Garde-fou                                                                                                                                            |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| I.O.I aurait été lue « en activité », alors que sa réunion s'est terminée fin décembre        | Le wiki donne deux séparations, 2017 et 2026 : le robot gardait la première. Et s'être reformé la même année suffisait                                         | La dernière date, comparée à celle de la reformation. Essayé sur 346 pages : quatre groupes changent (I.O.I, Astell, DUSTIN, NTB), avec raison. Test |
| Le bandeau de 53 groupes ne suivait plus leurs comebacks, BTS, BLACKPINK et TWICE compris     | Il ne vient que d'une chaîne qu'aucun autre artiste ne lit. Depuis que leurs membres ont leur page, ils la lisent aussi, et elle passait pour celle d'un label | Un soliste ne prend pas la chaîne de son groupe. Test                                                                                                |
| Les victoires d'avant l'arrivée d'un artiste restaient sans page : sept ici, quinze la veille | Les pages des vainqueurs ne sont relues que sur quatre semaines                                                                                                | À chaque passage, celles qui n'ont pas d'artiste sont comparées à tous les nôtres. Test                                                              |
| « The Energy Part.1 » d'Eric, chez lui et chez THE BOYZ                                       | Annoncée avant qu'il ait sa page, puis relue chez lui                                                                                                          | Elle le suit, au lieu d'exister deux fois. Test                                                                                                      |
| « Left the group in May 2023 », en anglais dans les sept langues                              | La phrase est gardée telle quelle en base                                                                                                                      | Traduite à l'affichage, avec le mois. Test                                                                                                           |

**Vérification** : chaque test échoue sans sa correction. Les cinq pages de billets ouvertes, les liens d'écoute aussi. « Séparé en 2026 » pour I.O.I vient de Kpop Wiki ; leur espace officiel b.stage ne répond plus.

## 2027-01-01 — La tournée d'Evan n'était à personne

**Branche** : `fix/tournees-des-solistes`.

**Trouvé** en cherchant des billets : des listes de concerts donnaient des dates que le site n'avait pas. Kpop Wiki, lui, connaît la tournée d'Evan, cinq villes.

| Erreur                                                                                         | Cause                                                                                                                                                             | Garde-fou                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| « EVERLASTING » d'Evan, et les sorties annoncées de Wonho, JAYN, Gaho, Mark… n'arrivaient plus | Le wiki écrit « Evan (born 2001) », « Wonho (singer) ». Depuis le 30 décembre, pour ne plus confondre deux Hyunjin, la parenthèse devait être un de leurs groupes | Le titre de sa page sur le wiki désigne l'artiste, avant tout le reste. Essayé sur les 1 662 dernières pages : 30 retrouvent leur artiste, aucune n'en change. Tests |
| Rien ne le montrait                                                                            | Une tournée sans artiste était oubliée en silence                                                                                                                 | Le robot liste ceux qu'il n'a pas reconnus (`strangers`, dans `scrape_log`)                                                                                          |

**Base** : 33 dates que ni le wiki ni KOPIS ne connaissent, chacune confirmée par l'artiste, la salle ou la billetterie : D.O. (cinq villes), Wonho aux États-Unis (dix), Evan, NouerA en Europe (cinq), et KARD, CRAVITY, NOWZ, OMEGA X, LATENCY, FIFTY FIFTY, hrtz.wav, 82MAJOR en Asie. Un second soir pour AKMU à Taipei et à Hong Kong, et pour BOYNEXTDOOR à Hong Kong.

## 2027-01-01 — Une émission qui n'existait pas, et 89 billets oubliés

**Branche** : `fix/emissions-grille-officielle`.

**Trouvé** par Rudy : « Music Core, demain à 15 h 15 », programme encore à venir à moins d'un jour ; et des concerts du lendemain sans bouton « Billets ».

| Erreur                                                                                       | Cause                                                                                                    | Garde-fou                                                                                                                                          |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Music Core annoncé le 2 janvier, Show Champion le 6. MBC rediffuse son festival ces jours-là | Le calendrier suppose une émission par semaine, et seules les pauses d'Inkigayo arrivaient toutes seules | La grille officielle de MBC confirme ou annule, dix jours à l'avance. Pour les autres, Wikipedia et les avis du carrd. Tests avec les vraies pages |
| L'alerte « la veille, sans programme » n'a rien dit                                          | Le programme du 19 décembre, relu à chaque passage, comptait pour celui du 2 janvier                     | Elle compare les dates. Test                                                                                                                       |
| « Programme à venir » à quelques heures d'une émission que rien ne confirme                  | Un jour habituel s'affichait comme une annonce                                                           | À partir de la veille au soir : « À confirmer ». Un test lit la ligne du calendrier                                                                |
| Music Core à 15 h 15, Inkigayo à 15 h 25, Music Bank à 17 h : 5 à 15 minutes à côté          | L'heure était écrite dans cinq fichiers, depuis mai                                                      | Un seul endroit, et la grille passe devant. Test                                                                                                   |
| Le contrôle « épisodes sans aucun passage » en signalait huit, à tort                        | Il comptait les best of, et les semaines où Music Bank désigne un vainqueur sans émission                | Il les laisse de côté                                                                                                                              |
| 150 concerts sur 332 sans billets, dont Minho à Taipei et QWER à Hong Kong                   | Une centaine de dates ajoutées le 26 décembre sans chercher leurs billets                                | 89 liens trouvés ; 61 restent, presque tous pas encore en vente. Contrôle `concerts_without_tickets` : ceux du mois sans lien                      |

**Vérification** : le vrai code sur la vraie grille, 32 samedis depuis juin : d'accord avec nos 27 épisodes, et avec nos quatre semaines d'absence. Les six pages de Wikipedia lues en entier. Chaque page de billets ouverte, sauf six qui refusent notre navigateur ou font patienter : leurs liens viennent de l'organisateur ou de la salle. Chaque test échoue sans sa correction.

**Base** : 89 liens, deux annulations, deux épisodes fantômes de Music Core retirés (26 septembre, 3 octobre).

## 2027-01-01 — Des dates de naissance fausses, et Taeyeon jamais lue

**Branche** : `fix/pages-des-solistes`.

**Trouvé** en vérifiant la nuit du robot « Clips manquants ». Les clips attendus sont revenus (17 : « How We Live », « BABYBOO », « Umm... Life »…), les 31 doublons sont rangés et le restent, les concerts aussi. Mais sept artistes finissaient encore en « page introuvable », sans qu'on sache lesquels.

| Erreur                                                                                                       | Cause                                                                                                                                                                                       | Garde-fou                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Taeyeon, Crush, Gaho, Doha, YENA, Youjoung : discographie jamais lue                                         | « Taeyeon » mène à neuf personnes. Le robot s'en sortait avec le groupe d'origine, et le leur n'est pas chez nous. Il trouvait la bonne page, puis relisait celle des homonymes par son nom | La page se reconnaît au compte Instagram ou à la date de naissance, et son adresse est gardée. Essayé sur les 223 solistes : tous trouvés. Contrôle `soloists_without_wiki_page`     |
| YENA née le 22 mai (c'est la Yena d'APRIL), Gunwook le 1er octobre, Juyeon, Rora, Wow… : seize dates fausses | Écrites avant que Kpop Wiki ne serve de source, et jamais comparées depuis                                                                                                                  | Le robot compare chaque date au wiki, un septième par jour, et signale un désaccord. Contrôle `disputed_birthdays`. Neuf des seize vérifiées sur une autre source : le wiki a raison |
| Une centaine de membres sans anniversaire, dont Manon et Sophia (KATSEYE)                                    | La date n'était cherchée que le jour de l'ajout. Si la page n'existait pas encore, plus jamais                                                                                              | Cherchée chaque jour tant qu'elle manque. Test                                                                                                                                       |
| Une même personne aurait eu deux anniversaires (YoungJun chez NND, Youn Young Jun chez hrtz.wav)             | On ne reconnaissait que le même nom et la même date                                                                                                                                         | Deux fiches rattachées ne comptent qu'une fois. Test                                                                                                                                 |
| « Isn't She Lovely? » de NAZE s'appelait « DREAM STAGE »                                                     | Les petits crochets japonais ｢｣ n'étaient pas lus comme des guillemets                                                                                                                      | Ils le sont. Test                                                                                                                                                                    |
| Deux « 쿠키 영상 », des scènes en plus, rangées comme des clips (Highlight, iii)                             | Le mot n'était pas dans la liste de ce qui n'est pas un clip                                                                                                                                | Il y est. Test                                                                                                                                                                       |

**« Young & Free » de Mark** est déjà sur le site, chez Xiumin : un clip n'a qu'un artiste.

**Base** : les seize dates, l'adresse des pages de solistes, les deux vidéos masquées, un titre.

## 2026-12-31 — Les clips de la nuit, relus un par un

**Branche** : `fix/noms-de-chansons`.

**Résultat du rattrapage** : 1 401 clips ajoutés chez 207 artistes, en trois passages. 6 425 clips visibles, contre 5 024 la veille. Les 496 artistes sont comparés au wiki. Tous les titres relus : aucun clip d'un autre artiste. Neuf clips rendus à des solistes, sans erreur. 137 doublons rangés, trois vidéos devenues privées retirées.

| Erreur                                                                                                               | Cause                                                                                                                                  | Garde-fou                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| « 1st MINI ALBUM [NEW TOMORROW] New Tomorrow », « [지리산 OST », « Special Clip » à la place d'une chanson           | Les titres des années 2010 s'écrivent autrement : tiret de version, crochets d'angle, série citée avant la chanson, artiste après elle | Huit règles, essayées sur les 6 425 clips : 96 noms changent, tous en mieux. Une cinquantaine de titres uniques corrigés en base. Tests avec les vrais titres |
| Le contrôle quotidien `clumsy_song_names` n'en voyait que douze                                                      | Il ne cherchait qu'une étiquette ou un nom trop long, et chez les clips principaux seulement                                           | Il voit aussi une parenthèse coupée, un crochet ou un guillemet resté, une version seule, chez tous les clips. Test                                           |
| Deux vignettes pour une chanson : « 두근두근 » et « Pitapat », « 호르몬전쟁 » et « War of Hormone »                  | L'artiste écrit en coréen, son distributeur en anglais : rien ne les rapprochait                                                       | L'autre titre contient le nom coréen, à trois jours près : une seule vignette. Trois passages simulés de suite, le deuxième ne change plus rien. Tests        |
| « How We Live » de KANG DANIEL, « 13월의 춤 » de SEVENTEEN, « BABYBOO » de NAZE refusés, alors que le wiki les donne | « Live », « Performance » et « Stage » suffisaient à écarter un titre qui dit pourtant « M/V »                                         | Pour un clip donné par le wiki, ces mots ne comptent plus si le titre dit « M/V ». Tests                                                                      |
| « Umm... Life » de BIBI refusé                                                                                       | 53 secondes, et le minimum est de 75                                                                                                   | 45 secondes quand le wiki confirme                                                                                                                            |
| « CITY BREEZE » de Jay Park, « 썸타 » de Heize… à personne                                                           | 39 solistes, les plus anciens, n'avaient pas leur nom coréen : le robot ne le cherchait que pour les groupes                           | Le rattrapage le lit sur leur page du wiki, sauf s'il est partagé. Leur nom de naissance aussi (69 manquaient) : KOPIS n'annonce IU que sous le sien. Test    |
| Le robot annonçait 68 clips « écartés », dont la plupart étaient déjà chez nous                                      | Il comptait tout ce qui n'était pas entré, doublons compris                                                                            | Il ne liste plus que ceux que nos règles refusent, avec leur titre                                                                                            |

**Robot « Clips manquants »** : tout le monde est passé, un passage par jour au lieu de trois.

**Base** : 54 titres corrigés, douze vidéos masquées (doublons, émission, medley, coulisses, extraits), quatre rangées en autres versions.

## 2026-12-30 — Un millier de clips que le site n'avait pas

**Branche** : `fix/clips-complets`.

**Trouvé** en comparant la page de Jung Kook à sa vraie discographie : pas de « 3D ». Puis IU : neuf clips, sans « Palette », « Celebrity », « eight » ni « LILAC ». Contrôle étendu à tout le site : les 6 700 pages de sorties que cite Kpop Wiki pour nos 504 artistes, relues d'un coup. 4 027 clips y sont nommés, 1 315 n'étaient pas chez nous, dont environ 750 de nos artistes ; les autres sont des bandes originales chantées par d'autres.

| Erreur                                                                                               | Cause                                                                                                                                                           | Garde-fou                                                                                                                                                                                                       |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| « 3D » de Jung Kook, « Celebrity » d'IU…                                                             | Le rattrapage lisait les pages une par une et s'arrêtait à la dix-huitième : 136 artistes en ont plus                                                           | Toutes, cinquante par requête. Test                                                                                                                                                                             |
| IU, TWICE, Stray Kids jamais comparés au wiki                                                        | Seuls les artistes de cinq clips ou moins l'étaient                                                                                                             | Tous y passent. Contrôle `unread_discographies` : personne sans relecture depuis quatorze jours                                                                                                                 |
| Aucun clip pour Huh Yunjin, Z.TAO, Handong ; onze manquants chez Jay Park                            | « HUH YUNJIN - 'I ≠ DOLL' » ne dit pas « MV », et le titre du clip de Handong ne la nomme pas                                                                   | Sur le disque d'un artiste, ce que le wiki appelle « Music video » est son clip, sauf si le titre dit le contraire (teaser, coulisses). Sur un disque à plusieurs, il faut son nom. Tests avec les vrais titres |
| « Welcome to the Show » de DAY6, « Live My Life » d'aespa refusés                                    | « Show » et « Live », dans le nom de la chanson, passaient pour une émission et un concert                                                                      | Le nom de la chanson ne compte plus. Test                                                                                                                                                                       |
| Des pages comeback sans vidéos                                                                       | Le titre « Music video » d'une page raconte souvent le tournage, plus haut que les liens : on lisait ce paragraphe                                              | « Video links » d'abord. Test                                                                                                                                                                                   |
| Deux clips de Lee Jinsol (April) chez JinSoul (LOONA)                                                | « 이진솔 » contient « 진솔 »                                                                                                                                    | `isNamesake` compare la famille. Essayé sur les 5 031 clips : ces deux-là, et eux seuls. Contrôle `clips_of_namesakes`                                                                                          |
| Le concert du DK de December chez le DK d'iKON                                                       | KOPIS donne « 한대규 », qui a les consonnes de « DK »                                                                                                           | Un sigle ne se compare plus à un prénom. Test                                                                                                                                                                   |
| La tournée de Jeonghan et Joshua chez Joshua seul                                                    | Joshua a sa page depuis ce matin, pas Jeonghan                                                                                                                  | Deux membres d'un groupe : c'est leur groupe. Tests, pour le wiki et pour KOPIS                                                                                                                                 |
| « Mine » de Chaeryeong, « COLOR EYE » de Park Woo Jin, quatre clips de Handong restés chez le groupe | Le titre commence par le groupe : « ITZY CHAERYEONG "Mine" »                                                                                                    | `isHisClip` accepte le groupe juste devant, mais pas une caméra braquée sur un membre. Tests                                                                                                                    |
| Remix et versions de concert de Kai, V, Jaehyun rangés comme des clips principaux                    | Le rangement quotidien ne regardait que quinze mois en arrière. Une page de soliste créée hier reçoit d'un coup ceux de 2017                                    | Il regarde tout, et passe aussi après chaque rattrapage. Un « visualizer » ne change plus de rangement chaque jour. Test                                                                                        |
| « Pas de vidéo » jamais lu par un lecteur d'écran, sur la vignette d'un passage                      | L'étiquette du lien remplace ce qui est écrit dessus. Le contrôle d'accessibilité ne l'a vu que ce soir : tripleS, première de la page, a un passage sans vidéo | Un texte en plus, pas à la place. Test                                                                                                                                                                          |
| Quatre chaînes de solistes illisibles                                                                | Un nom écrit en chinois (Handong), deux chaînes sans une seule vidéo, et une disparue (Woochan)                                                                 | Le nom se lit ; vide n'est plus une panne. Tests                                                                                                                                                                |

**Robot « Solistes »** : la file est vide, 134 pages. Un passage par jour au lieu de six. Les 62 dernières ouvertes, leurs 230 titres relus.

**Passage YouTube de 19 h** : 671 chaînes, 122 secondes, 1 396 unités sur 10 000. 25 clips ajoutés aux solistes, aucun d'un autre.

**Base** : les deux clips d'April et le concert de DK masqués, la tournée rendue à Seventeen, « Olivia Hye » ajouté à HyeJu, le lien mort de Woochan et celui de VVS retirés.

**Pas contrôlé** : les nouveaux clips un par un, puisqu'ils arrivent en quelques nuits. Les 750 titres ont été relus avant.

## 2026-12-30 — Bilan des fiches MusicBrainz, et Mark sans un seul clip

**Branche** : `fix/clips-solistes-en-tete`.

**Liens Spotify** : 2 911 disques sur 4 015, soit 72,5 % (69,3 % la veille). Encore 23 artistes avec des disques et aucun lien, contre 44. 0 page servie deux fois chez un artiste, au Japon comme en France. Sept liens posés par déduction, relus : tous bons. Des 89 artistes en attente, 77 sont relus : la moitié ont trouvé leur fiche, aucune n'est celle d'un homonyme. Les douze autres (Bobby, Minnie, Chaeyoung…) passent dans la journée : les solistes de la nuit ont pris leur tour.

| Erreur                                                                         | Cause                                                                                                                                                                                               | Garde-fou                                                                                                                                                                                    |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NAZE, YUHZ, B THE HOOD, n Moi, W3WAY… ont une fiche que le robot ne voyait pas | Il voulait qu'un de leurs disques porte le titre d'un de nos clips. Le seul EP de NAZE s'appelle « NAZE »                                                                                           | Leur compte Instagram noté sur la fiche suffit. Essayé sur les 90 artistes sans fiche : 26 trouvées, toutes bonnes. Par la chaîne YouTube, KISEO devenait IHOTEU : elle ne compte pas. Tests |
| B:DAWN aussi                                                                   | « 범 (BEOM) » chez eux, « BEOM » chez Apple                                                                                                                                                         | Le nom entre parenthèses se compare aussi. Test                                                                                                                                              |
| Mark (ex-NCT) : une page depuis août, et aucun clip                            | Sa page du wiki n'est connue que depuis le 28/12, et il attendait son tour de rattrapage. 49 solistes créés dans la nuit venaient de lui passer devant, alors que leurs clips étaient déjà cherchés | Une page de soliste naît avec la date de cette recherche. Et le rattrapage lit 40 artistes par nuit au lieu de 20                                                                            |
| Sa fiche chez NCT DREAM ne menait pas à sa page                                | Reliée à la main depuis NCT 127 seulement                                                                                                                                                           | Le robot « Solistes » relie chaque fiche de la même personne. Test                                                                                                                           |

## 2026-12-30 — Solistes : leurs prochains clips, les duos, et ceux qui ne sont plus là

**Branche** : `fix/solistes-suite`. Deuxième passage du robot à 5 h 11 : 43 pages de plus, 133 clips. Les 72 pages ouvertes, tous les titres relus.

| Erreur                                                                                                                                       | Cause                                                                                                                         | Garde-fou                                                                                                        |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Les nouvelles pages n'auraient pas reçu leurs prochains clips                                                                                | Le robot reprenait les anciens clips, sans relier la page à une chaîne YouTube. Seules les grandes agences l'étaient d'office | `linkSoloChannels` : sa chaîne, et celles de son groupe s'ils ont la même agence. Tests                          |
| Jonghyun (SHINee) allait avoir une page avec son âge et son prochain anniversaire. Sa fiche et celle de Moonbin (ASTRO) les affichaient déjà | La page d'un soliste était toujours créée « active », et la fiche ne regardait pas le statut                                  | Le statut suit la personne ; à la place, sa date de naissance. Test                                              |
| Un passage de « 정한×조슈아 » (Jeonghan et Joshua) chez Joshua seul                                                                          | Un duo ne se reconnaissait qu'avec des espaces autour du « × » ou du « & »                                                    | `isHisClip` les voit collés. Test                                                                                |
| Anthonny (TOZ) introuvable                                                                                                                   | Page créée sans portrait : elle n'est pas publiée, et sa fiche y menait                                                       | Pas de page tant qu'il n'a pas de portrait. Test                                                                 |
| « JOOHONEY _ Ride Or Die », « Say » au lieu de « Say I Love You », « SPECIAL CLIP »                                                          | « OST Part.2 » pris pour une version de la chanson, le mot « I » pour une barre, l'étiquette pour le titre                    | Quatre règles, essayées sur les 4 819 titres du site : huit changent, tous en mieux. Tests avec les vrais titres |

**Base** : trois duos « IRENE & SEULGI » rendus à Red Velvet, deux clips du groupe rendus à CATCH THE YOUNG.

## 2026-12-30 — Les trente premières pages de solistes, relues

**Branche** : `fix/solistes-premieres-pages`. Premier passage du robot « Solistes » à 3 h 39 (Tokyo) : 30 pages, 235 clips, 34 sorties et passages rendus. Chaque page ouverte, chaque titre relu : aucun clip d'un autre.

| Erreur                                                     | Cause                                                                              | Garde-fou                                                    |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Lu Yuting répondait aussi au nom de « Jessica »            | Son ancien nom, écrit en gras dans la première phrase du wiki                      | Ce qui suit « formerly » n'est plus un de ses noms. Test     |
| Pas d'anniversaire pour Ten, Wonho et Kang Hye Yeon        | On recopiait celui de leur fiche dans le groupe, vide                              | À défaut, celui de la page du wiki où mène leur groupe. Test |
| « Nayeon — Actif » dans le parcours de Nayeon              | L'étape solo prend le nom de la page                                               | « Solo — Actif »                                             |
| « 2e victoire, Music Core · With » : la deuxième de quoi ? | En français seulement, la phrase ne disait pas que le rang est celui de l'émission | « 2e victoire à Music Core »                                 |

## 2026-12-30 — Chaque passage sur la page du disque qui contient sa chanson

**Branche** : `fix/passages-bon-disque`. Trouvé en cherchant, parmi les 1 386 vidéos de passage, celles qu'aucune page comeback ne montrait.

| Erreur                                                                                                                                            | Cause                                                                                                                                    | Garde-fou                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Une cinquantaine de passages sur aucune page : « 15-LOVE » de Hearts2Hearts, « TEA » de HEART OF WOMAN, « Echo » de TUIDE, « 체포하겠어 » d'ILLIT | Les passages s'arrêtaient 35 jours après la sortie, ou à la sortie suivante. Une deuxième chanson de l'album se chante souvent plus tard | Un passage qui nomme sa chanson va au dernier disque qui la contient, jusqu'à 90 jours, comme une victoire. Test             |
| Les cinq passages de « With » de RESCENE absents                                                                                                  | « with » était lu comme « (with Untel) », même hors des parenthèses                                                                      | Seul ce qui est entre parenthèses peut être une mention. Test                                                                |
| « 하늘땅 별땅 » d'UNIS absent                                                                                                                     | Le wiki ne donne que le titre anglais                                                                                                    | L'autre nom s'apprend dans les vidéos qui écrivent les deux : « Sky Land, Star Land (하늘땅 별땅) ». Test                    |
| « RUDE! » compté pour le single japonais qui en a une version                                                                                     | La mention « (Japanese Ver.) » était retirée avant de comparer                                                                           | La télé coréenne chante l'originale : une version étrangère ou un remix ne compte pas. Test                                  |
| Les passages de Mimi, Yeonjun, Kihyun et Young K restés chez leur groupe, un autre compté deux fois                                               | Le robot « Solistes » ne déplace que ce qui est aux pages qu'il crée. Et « 미미 (오마이걸) » ne se reconnaît pas sans le nom coréen      | À chaque passage, il rend aussi ce qui est à ceux qui avaient déjà leur page, sans doublon, et retient leur nom coréen. Test |
| Deux boutons de passage ouvraient une vidéo devenue privée (i-dle, PLAVE)                                                                         | Le contrôle quotidien des vidéos supprimées ne regardait que les clips                                                                   | Il regarde aussi les passages : le passage reste, sans sa vidéo. Test                                                        |

**Vérification** : le nouveau tri rejoué sur toutes les vraies données avant la mise en ligne, puis les pages rouvertes.

## 2026-12-30 — Des vues pour l'API publique

**Branche** : `feat/api-publique`. Migration 0108 (schéma `api`), avec l'accord de Rudy.

**Quoi** : l'API publique ([kstage-api](https://github.com/RudyG93/kstage-api)) va lire cette base. La migration crée cinq vues, la liste des sources qu'on a le droit de redonner, et l'utilisateur `kstage_api`, qui ne lit que ces vues : cinq connexions au plus, trois secondes par demande. Aucune table ne change, et le site ne s'en sert pas.

**Pourquoi des vues** : elles décident de ce qui est public. Une vue ignore les règles d'accès (RLS) des tables, donc « pas d'image, pas de publication » et `hidden` y sont réécrits, et testés dans `kstage-api`.

**À retenir** : PostgreSQL refuse de supprimer une colonne lue par ces vues, et une nouvelle source de dates n'en sort pas toute seule. Les deux cas sont dans `PROJECT.md` § 3.

**Règles en double** : l'API recopie `mergeDiscs`, `displayEventTitle` et `artistOf`. Elle compare chaque jour son code au nôtre, sur les titres de nos tests : une nouvelle règle doit donc arriver ici avec un vrai titre en test.

**Retour en arrière** : `drop schema api cascade; drop role kstage_api;`

## 2026-12-30 — Chaque membre qui a sorti un disque seul a sa page

**Branche** : `feat/pages-solistes`. Robot « Solistes », six passages par jour.

**Pourquoi** : Rudy, sur « NA-sty » : « Nayeon n'a pas sa page. Alors que c'est elle la soliste du groupe qui a fait le plus de trucs. »

| Erreur                                                                                                         | Cause                                                                                                                                                                                                                                                                                                                                                       | Garde-fou                                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nayeon, Jihyo, Jungkook, V, D.O., Kai, Key, Onew, Taeyong, Irene, Wendy… sans page. Plus de cent vingt membres | En août, 103 candidats trouvés et 25 créés, ceux dont les clips étaient déjà chez nous. Nayeon n'en avait aucun : « NAYEON “POP!” M/V » ne nomme pas TWICE. La suite n'a jamais été faite, et l'outil a été supprimé le 27/12 comme « terminé ». Jungkook et V, eux, n'étaient même pas candidats : le wiki ne les range pas dans sa catégorie « soloists » | Un robot, plus une liste à finir. Il part de la page de chaque groupe et lit la discographie de chaque membre. Tests sur la vraie page de Nayeon    |
| « MJ (ASTRO) » compté pour ASTRO et pour MJ ; « HYUNJIN (Stray Kids) » serait allé chez Hyunjin de Loossemble  | Les robots cherchaient le nom, sans regarder le groupe entre parenthèses                                                                                                                                                                                                                                                                                    | `soloistNamed` pour les sorties et les programmes, `groupsInTitle` pour les passages : le membre s'il est bien de ce groupe, sinon le groupe. Tests |
| « M/V » contient le V de BTS, « New Rules » le New de The Boyz (évité)                                         | Un nom de quatre lettres ou moins est souvent un mot                                                                                                                                                                                                                                                                                                        | `namesSoloist` regarde des deux côtés du nom, et trie les chaînes d'agence. Essayé sur les 834 clips de solistes déjà en base                       |

**Règle** : un album, un mini-album ou un single album à soi, ou trois singles. Chez les groupes que le robot a trouvés seul, un disque de moins de trois ans. Les autres (« back to life » de Han) restent chez leur groupe, avec leur nom.

**Ce que fait le robot** : la page part de la personne qu'on connaît déjà (naissance, portrait). Ses sorties et ses passages la suivent, ses clips viennent des pages de ses disques. L'adresse est `/artists/nayeon`, ou `/artists/jaehyun-nct-127` quand ils sont plusieurs.

**Vérification** : le vrai code essayé sur les 1 227 pages de membres du wiki avant la mise en ligne. 129 retenus et relus un par un, noms, agences et dates compris ; une chanteuse pour enfants écartée.

## 2026-12-30 — Les clips que le wiki connaît et pas nous

**Branche** : `fix/clips-du-wiki`. Trouvé en regardant la page de « NA-sty », sans bouton « Voir le clip ».

| Erreur                                                                                                                  | Cause                                                                                                                                                     | Garde-fou                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Une vingtaine de clips de 2026 absents : « Next Chapter » de Hearts2Hearts, « Lucid Dream » d'IVE, « Float » de Taemin… | Parus sur une chaîne qu'on ne lit pas (Sony au Japon, celle de l'artiste). Le robot de rattrapage ne regarde que les artistes qui ont cinq clips ou moins | Le robot « Pages comeback » ajoute ceux que le wiki cite, avec les mêmes contrôles que les autres |
| « 𝐂𝐇𝐀𝐒𝐄𝐑 '𝐈𝐍𝐕𝐈𝐍𝐂𝐈𝐁𝐋𝐄' 𝐌𝐕 » n'était pas reconnu comme un clip                                                            | Des lettres décorées. Le nom de l'artiste les lisait déjà, pas le mot « MV »                                                                              | Remises en lettres simples. Test sur ce titre                                                     |
| Pas de clip sur la page du solo d'un membre                                                                             | Voulu : il ne nomme pas le groupe, donc il n'entre pas en base                                                                                            | La page ouvre celui que cite le wiki. Test                                                        |
| Une douzaine de pages presque vides dans le plan du site, alors qu'elles demandent à Google de les ignorer              | Le plan regardait si le wiki a une page, pas ce qu'elle contient                                                                                          | Il demande des titres ou des vidéos, comme la page                                                |

## 2026-12-30 — Pages comeback contrôlées : le solo d'un membre, et 26 passages d'homonymes

**Branche** : `fix/pages-comeback`. Migration 0107 (`events.stage_title`). Trouvé en ouvrant les 316 pages juste après le premier passage du robot, et en relisant le titre des 1 407 vidéos de passage.

| Erreur                                                                                                                                                                              | Cause                                                                                                                                                              | Garde-fou                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| « Gleam Hour » annoncé « Red Velvet » : c'est Wendy, seule. Une vingtaine de sorties                                                                                                | Un solo sans page est rangé chez le groupe, et tous les écrans écrivaient le nom du rangement                                                                      | `artistOf` écrit « WENDY (Red Velvet) » partout : page, liste, calendrier, agenda, notifications. Contrat `useful-links`                                                          |
| « CAN'T KILL ME » de Bailey montrait le clip de son groupe, paru le lendemain                                                                                                       | Un clip et une sortie à un jour près étaient réunis, sans regarder qui chante. Même règle dans `/comebacks`                                                        | Une seule règle pour les deux (`isSameRelease`) : pour un solo, le clip doit nommer le membre. Test                                                                               |
| Les passages d'EXO-KASE sur la page du solo de D.O. ; ceux de Kihyun sur celle de Minhyuk                                                                                           | Un passage ne gardait que le groupe, pas la chanson                                                                                                                | Le robot garde le titre de la vidéo. Un passage compte si elle nomme une chanson du disque. Test                                                                                  |
| **26 passages inventés**, depuis juin : le chanteur Jang Minho pris pour Minho, Park Woo Jin pour Jin, Lee Yeji pour Yeji, « Blue Crush » pour Crush, une reprise de BTOB pour BTOB | Un nom de scène est souvent le prénom d'un autre. Le piège était connu pour les membres (21/08), mais en août ces membres sont devenus des artistes à part entière | Le nom d'un soliste ne compte plus s'il finit un autre nom (`namesSoloist`, testé sur ces titres). « 원곡 » (chanson d'origine) est écarté. Contrôle quotidien `stages_of_others` |
| Une vieille victoire (« Bad ») sur la page suivante d'ATEEZ                                                                                                                         | Sans liste de titres, toutes les victoires de la période comptaient                                                                                                | Une victoire qui nomme une autre chanson est écartée. Test                                                                                                                        |
| « Summer, I » chez Eunji et chez Apink, « Serenade » en double, un disque d'UAU chez Dreamcatcher                                                                                   | Rangés avant que ces artistes aient leur page (juillet, août). Le tri regarde maintenant le soliste d'abord, mais l'ancien était resté                             | Contrôle quotidien `solos_under_group`                                                                                                                                            |
| WayV, RM, Suga, MISAMO, Tzuyu… : ni notifiés, ni proposés à Google                                                                                                                  | Ajoutés « en quarantaine », et seule la recherche de chaînes les en sortait. On leur avait déjà trouvé la leur                                                     | Le robot de notoriété les confirme dès qu'ils passent à la télé, sont suivis, ou liés à quelqu'un de connu. Test sur MISAMO                                                       |
| « 13th Mini Album “GOLDEN HOUR: Part. 4” » en titre ; l'adresse `/comeback/pentagon` ; « MiiWAN » sans son titre principal                                                          | Trois façons d'écrire qu'on ne lisait pas                                                                                                                          | Lues, avec les vrais titres en test                                                                                                                                               |

**Aussi** : à la place de « Kpop Wiki » et « YouTube », leur logo (idée de Rudy). Le nom reste dans l'infobulle et pour les lecteurs d'écran.

**Base** : 26 passages et deux doublons masqués, le disque d'UAU déplacé, l'adresse de « 겁쟁이 » corrigée (`pentagon-coward`).

**Limite** : quatre passages dont le diffuseur n'écrit le titre qu'en coréen (UNIS, Keyveatz) ne sont pas sur la page du comeback. Ils restent sur celles du groupe et de l'émission.

## 2026-12-30 — Page comeback, seconde partie : l'écran

**Branche** : `feat/ecran-comeback`. Adresse `/comeback/[slug]`.

**Quoi** : tout un comeback sur une page. L'affiche avec le compte à rebours ou le clip, une frise en quatre dates (premier teaser, sortie, premier passage, première victoire), la liste des titres avec le principal marqué, les teasers qui se jouent sur place, les clips, les passages et les victoires. On y arrive depuis `/comebacks`, le calendrier, l'affiche de l'accueil et des groupes, la page d'un clip, les notifications et l'agenda.

**Décisions** :

- **Un clip appartient à une sortie** si le wiki le cite, si sa chanson est sur le disque (à cent jours près, pour les extraits), ou s'il est paru le même jour. Règles dans `lib/comebacks/story.ts`, testées sur « Perfect Storm » de TXT.
- **Les passages** s'arrêtent à la sortie suivante ; une victoire compte si elle nomme une chanson du disque.
- **Une page vide n'est pas proposée à Google** : ni titres, ni vidéos, ni clip.
- **Les vidéos restent chez YouTube** : on garde leur numéro et leur jour, elles se jouent dans son lecteur.

## 2026-12-30 — Page comeback, première partie : les données

**Branche** : `feat/page-comeback`. Migration 0106 (`release_pages`).

**Pourquoi** : Rudy veut voir un comeback comme une période, pas comme une date : teasers, titres, clip, passages au même endroit. Il ne manquait que les titres et les teasers.

**Quoi** : le robot « Pages comeback » lit les deux sur Kpop Wiki, à 14 h et à 2 h (Tokyo), et donne une adresse à chaque sortie depuis janvier 2026. L'écran suit.

**Vérification** : le lecteur essayé sur les 1 823 vraies pages du wiki, et le rapprochement sur nos 316 sorties. 294 retrouvées et relues une par une, aucune fausse ; 228 ont leur liste de titres, 247 des vidéos.

## 2026-12-29 — Music Core : dix-huit passages qui n'existaient pas

**Branche** : `fix/programme-recopie`. Trouvé une heure et demie plus tard, en relisant le passage de 22 h 14.

| Erreur                                                                                             | Cause                                                                                                                                                                         | Garde-fou                                                                                                                                        |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| aespa, EXO, IVE, BESTie… annoncés à Music Core le 2 janvier. C'était le « best of » du 19 décembre | Jina a changé son écriture dans la journée : « \\[975회\\] » au lieu de « [975회] ». La date n'était plus lue, et le code mettait alors « samedi prochain », depuis le 29 mai | Le texte de Jina est remis en clair, à un seul endroit (contrat `jina`). Sans date, la source échoue au lieu de deviner. Tests sur la vraie page |
| Même devinette dans Inkigayo et Show Champion ; même écriture attendue chez Music Bank             | Même code recopié. Music Bank avait eu le même défaut, corrigé le 23/12 pour elle seule                                                                                       | Même correction, un test par source                                                                                                              |
| Le garde-fou contre les programmes recopiés n'a rien dit                                           | Il ne regardait que M Countdown, la seule source déclarée sans date                                                                                                           | Il regarde toutes les émissions : un programme identique au précédent est écarté. Depuis juin, les neuf autres cas étaient tous faux             |
| A2O LITE et BESTie affichées seules au « best of » du 19 décembre                                  | La page officielle le dit pourtant (« 하이라이트 특집 »), on ne le lisait pas                                                                                                 | Lu, et testé                                                                                                                                     |

**Base** : les vingt passages faux sont masqués. Ceux du 2 janvier sont à remettre un par un si l'artiste y chante vraiment, quand le vrai programme sort. La fiche en double d'Arahashi Tabi (StelLive) est supprimée, avec l'accord de Rudy.

## 2026-12-29 — Une page Spotify morte

**Branche** : `fix/page-spotify-morte`. Trouvé en ouvrant les 151 liens qui viennent du seul Kpop Wiki.

| Erreur                                                                | Cause                                                              | Garde-fou                                                                                                                                                        |
| --------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| « Closer » de Gehlee ouvrait « Album introuvable » (relevé la veille) | L'adresse notée sur le wiki est fausse, et rien ne pouvait le voir | Elle est écartée (`GONE`, avec un test). Pas de contrôle automatique : Spotify interdit aux robots de relever ses pages. Les liens du wiki se rouvrent à la main |

**Vérification** : les 150 autres s'ouvrent, avec le bon titre. Les liens notés aussi chez MusicBrainz ont été essayés par échantillon (74, tous bons), pas un par un.

## 2026-12-29 — Quarante-quatre artistes sans un seul lien Spotify

**Branche** : `fix/fiches-introuvables`. Trouvé en faisant le bilan de la relecture de MusicBrainz.

| Erreur                                                                                                                 | Cause                                                                                                                                                                                                         | Garde-fou                                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| WayV, Yves, Young K, Bobby, Minnie, YOUNITE… : des disques, et rien que des loupes. 89 artistes sans fiche MusicBrainz | Le robot cherchait un seul nom, parmi les cinq premiers résultats, et voulait un de nos clips pour preuve. WayV s'y appelle « 威神V », Minnie passe après Memphis Minnie, et Young K n'a aucun clip chez nous | Il cherche sous tous les noms connus, parmi cinquante résultats, et un disque d'Apple Music suffit comme preuve. Test sur WayV et Minnie |
| « 我们都很棒 » de Yuqi menait à « Fly to the youth », de NOWZ                                                          | Deux titres en langues différentes, à un jour près : le site y voyait une traduction. Yuqi est seulement invitée sur le second                                                                                | Une traduction doit être sortie le même jour. Test sur ces deux titres                                                                   |

**Vérification** : les 132 liens posés par déduction relus un par un. Un seul était faux, et la nouvelle règle ne change que lui. 0 doublon, 0 page servie deux fois chez un artiste, au Japon comme en France.

## 2026-12-29 — Cinq clips solo devenus invisibles

**Branche** : `fix/clips-solo-visibles`. Trouvé en contrôlant les clips arrivés dans la nuit.

| Erreur                                                                                                      | Cause                                                                                                        | Garde-fou                                                                             |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| « MY BLOOD » de Margo (N-ID) et « 너만 봐 » de U.Ji (BESTie) absents des Clips et de la page de leur groupe | La correction de la veille les a étiquetés « clip d'un membre », une étiquette que ces pages ne montrent pas | Un solo n'est mis de côté que si le membre a sa propre page. Test sur le cas de Margo |
| Trois solos d'ARTMS (Choerry, JinSoul, Kim Lip) dans le même cas depuis juin                                | Même règle, écrite le 17/06                                                                                  | Le même                                                                               |

**Quoi** : l'image d'un groupe écarte maintenant tout clip d'un ou deux de ses membres, visible ou non. La base est corrigée, et les vidéos solo de Mimi et de Hyojung sont passées sur leur page. Les sept solos d'ONEUS, annoncés « à corriger » la veille, étaient à leur place : leurs membres n'ont pas de page.

**Vérification des clips de la nuit** : 63 clips arrivés aux Clips du soir, 52 au rattrapage. Tous relus : bon artiste, ni coulisses ni paroles. « J'LEA » est bien Lea d'I.MET.U (Kpop Wiki). Quatorze artistes reliés à la chaîne de leur agence, aucun à tort.

**Liens Spotify, chiffre final du 28/12** : 2 682 disques sur 3 871, soit 69 %.

## 2026-12-28 — Mimi seule pour illustrer OH MY GIRL

**Branche** : `fix/clip-solo-image`. Trouvé en relisant les 31 images changées ce jour-là.

| Erreur                                                                           | Cause                                                                                                                 | Garde-fou                                                |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| L'image d'OH MY GIRL montrait le clip solo de Mimi                               | Une sous-unité cherche ses clips sur la page de son groupe. Le même chemin menait un groupe à la page de ses solistes | Test : un groupe ne prend rien sur la page d'une soliste |
| Cinq clips solo de Mimi, Hyojung, Margo et U.Ji rangés comme des clips de groupe | Le titre « HYOJUNG (OH MY GIRL) » cite le groupe, et le robot n'allait pas plus loin                                  | Test sur ces titres ; base corrigée                      |

**Vérification** : la règle essayée sur les 3 202 clips des groupes, cinq changent, tous justes. Aucun autre groupe n'a pour image un clip pris chez une soliste. Les duos (« JEONGHAN X WONWOO ») restent des clips de groupe : ils n'ont pas une membre, mais deux.

## 2026-12-28 — Portraits libres : « HTTP 414 »

**Branche** : `fix/portraits-414`. Trouvé en relisant le passage du robot Images.

| Erreur                                         | Cause                                                                                                                                                                                                                        | Garde-fou                                                                                                        |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Le robot n'a cherché aucun portrait ce jour-là | La question à Wikidata partait dans l'adresse, avec un identifiant par groupe. Il y en a plus chaque jour (la relecture de MusicBrainz ajoute des liens), et l'adresse a dépassé la limite (entre 4 092 et 5 642 caractères) | La question part dans le corps de la demande, pour Commons aussi. Test avec 300 groupes : l'adresse reste courte |

**Vérification** : le même appel dans le navigateur, avec 600 groupes : réponse complète. Aucun portrait n'a été effacé, le robot s'arrête quand Wikidata ne répond pas.

## 2026-12-28 — Plus de liens Spotify directs

**Branche** : `feat/liens-spotify`. Migration 0105.

**Pourquoi** : Rudy : la recherche Spotify trouve presque toujours le disque, alors pourquoi pas le lien direct ? Parce que seul Spotify connaît toutes ses adresses, et qu'il ne les donne plus. Le site met le lien dès qu'une source libre l'a noté. Mesuré sur 3 866 disques : 55 % avant, 61 % avec ce lot, et 142 artistes que MusicBrainz n'a pas encore relus.

| Erreur                                                                                 | Cause                                                                                          | Garde-fou                                                                                          |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| « AD MARE » de NMIXX, « The Feels » de TWICE sans lien, alors que la page était connue | Le même titre existe en single et en EP. La page allait au single, que la liste écarte ensuite | Test : la page passe à l'EP s'il est sorti le même jour, jamais à un album sorti un mois plus tard |
| « HOP » et « DO IT » de Stray Kids sans lien                                           | MusicBrainz les range en « mixtape », que le robot écartait comme un remix                     | Test sur ces types                                                                                 |

**Quoi** : les pages Spotify notées sur Kpop Wiki, relevées une fois par jour. Suga, B THE HOOD et six autres, sans aucun disque, ont maintenant une liste.

**Vérification** : le vrai code sur les 356 artistes et les 2 192 pages du wiki. 0 doublon, 0 page servie deux fois, chaque attribution relue. Trente nouveaux liens tirés au sort et ouverts : trente bons titres. Là où les deux sources donnent une page, 151 sont identiques et 30 sont une autre édition du même disque.

## 2026-12-28 — Des solistes sans aucun clip

**Branche** : `fix/clips-manquants`. Trouvé en vérifiant la page d'oftheblue.

| Erreur                                                              | Cause                                                                                                                                   | Garde-fou                                                                                       |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Jimin, Jin, Kevin… sans aucun clip ; dix-neuf solistes jamais relus | Le robot qui rattrape les clips lisait la page « Jimin » du wiki, une page d'homonymes, et concluait qu'il n'y avait rien               | Test sur la vraie page : il doit lire « Jimin (BTS) », jamais celle d'un autre                  |
| « Don't Forget Sweet », premier clip d'oftheblue, absent du site    | Un artiste ajouté par le robot n'a que sa chaîne ; le clip est sorti chez JYP. Connu depuis juillet, et corrigé à la main à chaque fois | Le robot relie seul un artiste à la chaîne de son agence (13 artistes concernés), avec son test |
| Suga et Park Junhee sans clip                                       | Ils signent « Agust D » et « JUNHEE »                                                                                                   | Noms ajoutés en base                                                                            |

**Vérification** : les pages de 35 solistes lues dans le navigateur, et les titres de leurs 1 411 vidéos passés par les contrôles du robot. Deux vidéos de trop (paroles en chinois, coulisses en thaï), désormais refusées.

## 2026-12-28 — « Rien de prévu » sous « J-14 »

**Branche** : `fix/a-venir`. Signalé par Rudy sur la page d'oftheblue.

| Erreur                                                                                                | Cause                                                                                                 | Garde-fou                                                                          |
| ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| La page d'un artiste annonçait sa sortie en haut, et « Rien de prévu » dans « À venir » (9 artistes)  | La sortie à l'affiche était retirée de la liste, pour ne pas la répéter. Seule, elle la laissait vide | Contrat `upcoming-lists` : il lit l'écran avec les données d'oftheblue             |
| « Rien de prévu » au-dessus de dates de tournée (13 artistes)                                         | Les concerts ont leur propre cadre, la liste ne les connaissait pas                                   | Le même : plus de cadre vide quand des concerts suivent                            |
| Sur l'accueil, « Rien dans les sept prochains jours » pouvait s'écrire sous un comeback de la semaine | La même que la première                                                                               | Le même                                                                            |
| « Prochain comeback » pour un groupe qui n'a pas débuté                                               | Le mot était écrit en dur                                                                             | Le même : le jour des débuts, l'affiche, l'étiquette et la tuile disent « Débuts » |

Un seul cadre « À venir » sert maintenant aux groupes et aux solistes (`upcoming-panel.tsx`), au lieu de deux copies. Heure de la sortie d'oftheblue précisée : 18 h à Séoul.

## 2026-12-28 — Les concerts en Corée, par KOPIS

**Branche** : `feat/kopis`. Migration 0104. Rudy a créé la clé et retiré celles de Spotify de Vercel.

**Quoi** : le registre public des spectacles en Corée devient la deuxième source de concerts. Au premier relevé, 13 dates que le site n'avait pas (Mamamoo, AKMU, ONF, iKON, SF9, N.Flying, PENTAGON, Eunji…) et la page de billets de celles qu'il avait.

**Vérification** : la reconnaissance a tourné sur les 363 concerts à venir de leur site, relus un par un. 24 trouvés, 23 pris, tous justes ; le dernier, « HIGHLIGHT Ⅴ » de Touched, est resté « à vérifier ». L'essai a aussi trouvé deux défauts avant la mise en ligne : un nom à tiret (« J-Hope ») arrêtait tout, et les liens Melon s'ouvraient sur une page vide hors de Corée.

**Premier passage en ligne** (0 h 52) : 13 concerts ajoutés, 7 pages de billets, aucun doublon. Les liens de billets ouverts un par un ; Ticketlink vérifié par Rudy.

**Concerts corrigés à la main le même soir**, d'après les sites officiels : FTISLAND (Taipei le 17, Tokyo les 20 et 21 janvier), ENHYPEN (Berlin le 6, Londres le 8 mars), ALL(H)OURS (Jersey City, et leurs billets), EVNNE (salle de Taipei). Pour ENHYPEN, c'est la page de Kpop Wiki qui oublie ces deux soirs : ajoutés sans source, ils céderont leur place si elle se corrige.

**Décision** : le wiki garde la priorité. KOPIS annonce NCT WISH les 15 et 16 janvier ; Melon et la presse, du 14 au 16, comme le site.

## 2026-12-27 — Sans l'API de Spotify

**Branche** : `feat/sans-api-spotify`. Migration 0103.

**Pourquoi** : le 7 janvier 2027, Spotify interdit de garder ses données et de les relever par robot. Rudy : « si vraiment c'est interdit, on fait ce que tu as à faire », et « y a-t-il pas moyen d'utiliser un élément de Spotify sans le sauvegarder en base ? ».

**Quoi**

- **L'image d'un groupe suit son dernier clip.** 160 groupes, chacun regardé sur planche. Elle change toute seule à chaque sortie, ce que Rudy demandait à Spotify. Cloudinary compte les visages pour écarter décors et titres, et retire les bandes noires. Les 51 solistes prennent leur portrait.
- **« Ses titres les plus écoutés »** : le lecteur d'artiste de Spotify, sur chaque fiche. Sa photo et ses titres du jour, sans rien chez nous.
- **La page Spotify de chaque disque vient de MusicBrainz**, édition par édition. EXO y gagne « LOVE ME RIGHT », « LOTTO » et « THE POWER OF MUSIC » ; aespa, « LEMONADE » et « Better Things ». Page inconnue : une loupe ouvre la recherche.
- Le robot Pages Spotify, ses 385 lignes et ses quatre colonnes disparaissent.

| Erreur                                                                             | Cause                                                                                                       | Garde-fou                                                                                        |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| J'avais écrit le matin même que garder le numéro d'une page Spotify était conforme | Conditions lues en résumé, pas en entier                                                                    | Contrat `spotify-links-only`, et la base refuse une image de chez eux                            |
| Chen, Doha et Kevin en solo, Nana et Yuki d'EL7Z UP avaient la photo d'un homonyme | Le robot cherchait « Chen (AM8IC) » pour le Chen d'EXO : il retrouvait les groupes d'un soliste par son nom | Par sa fiche. Et `showsNamesake` : « AM8IC_Chen » n'est pas à un autre Chen. Tests               |
| Paul Kim et Natty montraient 14 clips d'autres chanteurs                           | Deux chaînes du même nom, attribuées en mai et en août, avant qu'on exige un signe coréen                   | Clips masqués, bonnes chaînes posées. Les 17 chaînes qui diffèrent de MusicBrainz ont été relues |

**Vérification** : le vrai code essayé sur les vraies fiches d'EXO, aespa, ATEEZ, Red Velvet et ZEROBASEONE. Aucune page déjà connue n'y est perdue.

## 2026-12-27 — Les liens des homonymes

**Branche** : `fix/liens-homonymes`.

**Pourquoi** : Rudy demande s'il existe de meilleures sources. En comparant les 207 liens Spotify d'artistes à Wikidata et à MusicBrainz, trois menaient à quelqu'un d'autre. Le reste a suivi en relisant tous les comptes X, Facebook, TikTok et Instagram.

| Erreur                                                                                                                             | Cause                                                                                                                                                                               | Garde-fou                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| TIMT avait les réseaux et la photo d'un beatmaker de Tokyo, NATTY ceux d'un chanteur de reggae, AVION et Puzzle un lien d'un autre | À l'ajout d'un artiste, sa fiche MusicBrainz se cherchait par le nom ; un homonyme était refusé si son pays n'était pas la Corée, mais leur recherche ne donne pas toujours le pays | Il faut un compte YouTube ou Instagram en commun, sinon une fiche qui dit « Corée ». Tests avec les vraies fiches    |
| A.C.E avait pour image la pochette d'un duo japonais, « ACE »                                                                      | Un lien Spotify posé en mai, cru sur parole depuis : « par leur lien, aucun homonyme possible »                                                                                     | Une fiche qui n'est pas coréenne doit porter un de nos disques. Sinon « lien Spotify à revoir » dans `/admin/robots` |
| Le bouton X de YUTA ouvrait KKBOX ; YouTube ouvrait YouTube Music pour trois artistes                                              | « x.com » cherché n'importe où dans l'adresse : il est dans « kkbox.com »                                                                                                           | Le service se lit sur le nom du site entier. Contrôle quotidien « Liens vers un autre site que celui annoncé »       |
| 112 sorties affichaient 18:00 sans que personne ne l'ait annoncé                                                                   | Le premier disque d'un groupe ajouté prenait l'heure habituelle des sorties                                                                                                         | `debutRelease` : minuit et `tentative`, « heure pas annoncée ». Test                                                 |

**En base** : liens des huit fiches corrigés, image d'A.C.E et de TIMT remplacée par celle de leur chaîne, 112 sorties ramenées à minuit. Puzzle (séparé en 2025) n'a plus d'image à lui : sa fiche n'est plus publiée.

**Sources examinées** : voir `SCRAPING.md` § 11. **À décider** : Spotify, dont les règles changent le 7 janvier (`BACKLOG.md`).

## 2026-12-27 — Trois tables vides en moins

**Branche** : `chore/tables-vides`. Migration 0102.

**Quoi** : `event_suggestions`, `artist_suggestions` et `monthly_winner` supprimées, avec le type `suggestion_status`. Accord de Rudy. Les suggestions passent par « Un avis ? » (`feedback`) depuis l'été, et le gagnant du mois n'a jamais été calculé.

**Vérification** : zéro ligne dans chacune, aucune clé, fonction, vue ou déclencheur qui en dépende.

**Dans cet ordre** : le code d'abord, la base ensuite. La sauvegarde quotidienne lisait encore `monthly_winner` ; la table supprimée avant, elle échouait.

| Erreur                                                        | Cause                                                             | Garde-fou                                              |
| ------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------ |
| Le crédit de Kpop Wiki menait à la licence 4.0, il est en 3.0 | Un seul lien pour deux sources : Wikipedia, elle, est bien en 4.0 | `date-credit.test.tsx` lit l'adresse de chaque licence |

## 2026-12-27 — Un dépôt sans restes

**Branche** : `chore/menage`.

**Pourquoi** : Rudy, en parcourant GitHub : « il y a beaucoup de dossiers qui datent […] est-ce qu'il n'y a pas du surplus, des choses dépassées, périmées et donc à supprimer ? ». Il y en avait : un tiers des documents et deux scripts sur trois parlaient d'un site qui n'existe plus.

**Retiré** (tout reste dans git, dernier commit complet : `e75a939`)

- `design_handoff_kstage_theme/` et `design_handoff_kstage_redesign/` : les maquettes de juin et juillet, intégrées depuis. `.cursor/` : des consignes en double ou qui citaient des fonctions disparues ; la seule qui manquait ailleurs est passée dans `CLAUDE.md`.
- Sept audits, dix plans et archives, le brief de juin.
- 23 scripts dont le travail est fini, ou qu'un robot a repris. Deux étaient dangereux : `seed-group-aliases` aurait effacé les noms coréens ajoutés depuis, `audit-mv-catalog --write` supprimait des clips au lieu de les masquer.
- Du code que rien n'appelait : un composant, un module, deux fonctions, la promotion en lot des solistes. Et une soixantaine d'exports inutiles.

**Remis à jour** : le `README` (il annonçait huit tables et des suggestions de visiteurs), `PROJECT.md` (quatre groupes « au lancement »), `BACKLOG.md` (seulement ce qui reste ouvert), `RISKS.md` (avec la sécurité). Le journal d'avant la pause a son propre fichier.

**Plus lisible** : 110 noms de variables en français passés en anglais, comme le reste du code. Environ 300 commentaires citaient un « Lot 4 » ou un « §7.6.1 » qu'on ne peut plus ouvrir.

| Erreur                                                  | Cause                                                                                                                          | Garde-fou                                                                                                               |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Des restes de sept mois                                 | Rien ne disait de supprimer un plan ou un script terminé                                                                       | Règle dans `CLAUDE.md`, et `knip` dans la CI : un fichier ou un export inutilisé la fait échouer                        |
| Des consignes vers des fichiers disparus                | On supprimait le fichier, pas ce qui le citait                                                                                 | Contrat `file-references`                                                                                               |
| La base figée dix secondes à 16:23                      | Les tests dans un navigateur, lancés à chaque livraison, lisent la vraie base : 1 400 demandes en une minute, deux fois par PR | Un test à la fois, et sur la PR seulement                                                                               |
| Les dates de naissance auraient cessé d'arriver (évité) | En renommant une variable `parse`, j'avais aussi renommé un champ de la réponse de Fandom. Aucun test ne lisait cette réponse  | Trouvé en comparant le code compilé avant et après, fichier par fichier. Un test lit maintenant la réponse telle quelle |

**Vérification** : 169 fichiers modifiés sont identiques une fois compilés, aux noms près ; les autres écarts ont été lus un par un. 5 803 tests, le site construit et ouvert page par page.

**Gardé exprès** : les 101 migrations (elles reconstruisent la base, dans l'ordre), et neuf scripts, listés dans `scripts/README.md`.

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

---

Avant la pause (mai à août 2026) : [`JOURNAL_2026_mai-aout.md`](./JOURNAL_2026_mai-aout.md).
