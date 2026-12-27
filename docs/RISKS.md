# RISKS — limites gratuites et sécurité

> Ce qui peut casser, ce qu'on accepte, et ce qui protège le site. À relire avant de chercher des visiteurs.

## 1. Une source d'émissions fragile

Les programmes des émissions passent par `r.jina.ai`, un service gratuit qui rend lisibles les pages faites en JavaScript (`SCRAPING.md §9`). Il peut disparaître, ou servir une copie périmée : c'est déjà arrivé.

**Si ça arrive** : on accepte un trou d'une semaine, plutôt que d'insister contre un `robots.txt`. Les épisodes diffusés, eux, viennent des chaînes YouTube des diffuseurs et ne dépendent pas de ce service.

## 2. Les offres gratuites

| Service       | Limite                                                                                                 | Quand ça coincerait                    | Prix ensuite |
| ------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------- | ------------ |
| Vercel Hobby  | Usage non commercial, une tâche planifiée tourne une fois par jour                                     | Un pic de visites, ou un site payant   | 20 $ / mois  |
| Supabase Free | 500 Mo de base, 5 Go sortis par mois, aucune sauvegarde                                                | Base au-delà de 400 Mo                 | 25 $ / mois  |
| YouTube       | 10 000 unités par jour, 13 à 20 % utilisées                                                            | Relancer des robots à la chaîne        | —            |
| Spotify       | Environ 140 demandes par jour, puis coupure de 24 h. Règles du 7 janvier 2027 : ne rien garder en base | Deux robots qui l'interrogent ensemble | MusicBrainz  |

La base est petite : **vingt pages ouvertes d'un coup suffisent à la figer** quelques secondes (27 décembre 2026). Tout ce qui l'interroge en masse, un contrôle, un test, une future API, va doucement et garde ses réponses en cache.

## 3. Le minimum pour que le site vive

Il tourne seul. Une visite de `/admin` par semaine suffit : la page dit ce qui attend une décision et quel robot est en panne. Deux semaines sans y toucher ne cassent rien. Au-delà de 60 jours sans aucun commit, GitHub arrête la surveillance quotidienne.

## 4. La sécurité, telle qu'elle est

- **Accès aux données** : RLS sur toutes les tables, écrite dans la même migration que la table. La clé `service_role` ne sort jamais du serveur.
- **Administration** : `src/app/admin/layout.tsx` ferme toutes les pages d'un coup, et chaque page et action revérifie.
- **Comptes** : Google, Discord ou e-mail, gérés par Supabase. Mots de passe de 15 caractères, et ceux qui ont fuité ailleurs sont refusés.
- **Écritures publiques** : limitées par visiteur (`consume_rate_limit`). Les textes sont affichés par React, jamais comme du HTML.
- **En-têtes** : HTTPS forcé, page jamais affichable dans une autre, et liste fermée des sites autorisés (CSP, `next.config.ts`). Les scripts en ligne restent permis : les interdire obligerait à recalculer chaque page à chaque visite.
- **Données lues ailleurs** : vérifiées avant d'entrer en base.
- **Dépendances** : Dependabot chaque lundi, `npm audit` dans la CI.
- **Sauvegarde** : chaque jour, quatorze gardées (Admin → Robots). Les comptes n'y sont pas.

**Avant d'ouvrir les commentaires** : essayer d'y glisser du code, de voter pour soi, de modifier son rôle, et d'ouvrir `/admin` sans droit.
