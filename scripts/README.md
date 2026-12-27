# scripts/ — à lancer à la main

Les robots font le travail quotidien (`/admin/robots`). Ces scripts servent aux cas qu'ils ne couvrent pas. Ils lisent `.env.local` et touchent la **vraie base** : sans option, la plupart montrent ce qu'ils feraient, sans rien écrire.

```bash
npx tsx scripts/<nom>.ts
```

| Script                          | Quand s'en servir                                              | Pour écrire           |
| ------------------------------- | -------------------------------------------------------------- | --------------------- |
| `restore-catalogue.ts`          | Remettre une sauvegarde téléchargée depuis Admin → Robots      | `--write`             |
| `audit-mv-titles.ts`            | Le contrôle « clips au titre refusé » trouve quelque chose     | `--hide`              |
| `discover-mv-channels.ts`       | Un groupe n'a pas de clip : trouver la chaîne qui les héberge  | n'écrit jamais        |
| `backfill-youtube.ts`           | Lire tout le passé d'une chaîne qu'on vient d'ajouter          | écrit toujours        |
| `backfill-mv-search.ts`         | Une chaîne trop grosse pour être lue en entier (1theK)         | écrit toujours        |
| `backfill-episode-numbers.ts`   | Des épisodes d'émission sans numéro                            | `--apply`             |
| `run-aired-shows-once.ts`       | Reconstruire des épisodes plus vieux que ce que le robot relit | `--apply`             |
| `reprocess-oversized-photos.ts` | Des photos trop lourdes dans le stockage                       | `--apply`             |
| `generate-icons.mjs`            | Le logo a changé                                               | écrit `public/icons/` |

L'en-tête de chaque fichier détaille ses options. Un script dont le travail est fini se supprime.
