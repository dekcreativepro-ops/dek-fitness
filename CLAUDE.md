# DEK FITNESS : consignes pour toute IA qui travaille sur ce projet

Parle **français** avec le fondateur (il n'est pas développeur et dicte souvent ses messages : cherche l'intention, et vérifie si elle n'est pas claire). Réponses courtes et concrètes.

## Au début de chaque session
1. Récupère la dernière version : `git status`, puis `git fetch` et, si rien n'est en cours, `git switch design/refonte-studio` et `git pull --ff-only`.
2. Lis **`docs/SUIVI-PROJET.md`** en entier (état, prochaine étape, choix du fondateur, pièges). Avant de toucher au code, lis aussi `AI_HANDOFF.md` (règles techniques).
3. Dis en quelques lignes ce que tu as compris et la prochaine étape. Le fondateur veut que tout soit revu **avant** les modifications.

## Pendant le travail
- Une **seule IA à la fois** sur le projet.
- Branche de travail : **`design/refonte-studio`** (un push sur cette branche lance la compilation de l'APK sur GitHub).
- Le dépôt est **public** : jamais de clé, de mot de passe, de numéro de client ni de contenu de `.env.local` dans un fichier suivi par git, un message de commit ou la note de suivi.
- Ne présente jamais comme vérifié ce qui ne l'a pas été.

## « Fais la passation » (et après chaque tâche terminée)
Cette phrase du fondateur vaut accord pour le commit et l'envoi sur GitHub.
1. Mets à jour `docs/SUIVI-PROJET.md` : la section « Dernière passation » (date, ce qui est fait, ce qui est vérifié et ce qui ne l'est pas, prochaine étape, décisions en attente), puis les autres sections touchées.
2. Lance `npm run build` et `npm run lint` ; si `server/` a changé, `npm run pay-test`.
3. Commit, puis `git push origin design/refonte-studio`. Si l'envoi est refusé, donne la commande au fondateur et écris dans ta réponse que **l'autre IA ne verra rien tant que l'envoi n'est pas fait**.
4. Termine par un résumé de quelques lignes.

N'attends pas la fin de tes jetons : fais la passation dès qu'une tâche est finie.
