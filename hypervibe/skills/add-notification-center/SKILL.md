<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-notification-center
description: Ajoute un centre de notifications in-app à une app Next.js : une cloche dans la barre de navigation, avec une pastille du nombre de notifications non lues, un panneau déroulant qui liste les notifications, et l'état lu/non-lu. Crée la table `notification`, le helper serveur `notifyUser`, le router tRPC et le composant cloche. Indépendant de /add-push-notification (aucun ordre imposé) : si le push est présent, le helper `notifyUser` envoie aussi une notification système. Dépend de /add-db et de /add-auth (mode users).
argument-hint: ""
---

# Add Notification Center : cloche in-app (badge + liste)

Tu ajoutes un **centre de notifications dans l'app** : une cloche avec une pastille du nombre de non-lues, un panneau qui liste les notifications, et le marquage lu/non-lu. C'est différent du push système : ici les notifs **vivent dans l'app** et restent consultables. Tu parles en français.

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` : décris en langage simple.

## Public non-tech : règles de langage

Zéro jargon gratuit. "Centre de notifications" = "la petite cloche en haut de l'app, avec le compteur de nouveautés et la liste". Pas de commandes à taper par l'utilisateur.

---

## Step 0 : Re-run ? (idempotence)

Marker `hypervibe:notification-center` en tête de `<WEB_DIR>/src/server/notify.ts`.

```bash
test -f "<WEB_DIR>/src/server/notify.ts" && grep -q "hypervibe:notification-center" "<WEB_DIR>/src/server/notify.ts" && echo present || echo absent
```

- **present** → menu : (1) réinstaller la cloche, (2) régénérer le router, (3) re-câbler le push si `/add-push-notification` a été posé depuis. Traiter puis sauter au résumé.
- **absent** → Step 1.

Chemin templates/scripts : `${CLAUDE_SKILL_DIR}/../../templates/notif-center/`.

---

## Step 1 : Prérequis

1. **Detect project root** : invoke `_detect-project-root` → `WEB_DIR`, `IS_MONOREPO`, `IS_NEXTJS`. Abort si pas Next.js.
2. **Base de données** : invoke `_check-deps db`. Si `db_ok = false`, proposer `/add-db`, puis re-check.
3. **Auth en mode users** : lire `<WEB_DIR>/src/server/auth.ts`, chercher le marker `// hypervibe:auth-modes`. S'il ne contient pas `users`, proposer `/add-auth` (mode users) : les notifications sont rattachées à un utilisateur connecté.

(Pas de dépendance à `/add-pwa` ni `/add-push-notification` : le centre in-app est autonome.)

---

## Step 2 : Table des notifications

1. Insérer `templates/notif-center/schema-snippet.ts` dans le schéma Drizzle (`<WEB_DIR>/src/server/db/schema.ts`, ou `packages/db/src/schema.ts` en monorepo), après la table `users`. Vérifier les imports (`boolean`, `index`, `text`, `timestamp`, `sql`, `createTable`, `users`).
2. `cd "<WEB_DIR>" && pnpm db:push`.

---

## Step 3 : Helper serveur `notifyUser` (+ câblage push si présent)

1. Copier `templates/notif-center/notify.ts` vers `<WEB_DIR>/src/server/notify.ts` (garder le marker `// hypervibe:notification-center` en tête et `// hypervibe:notify-push` dans la fonction).
2. **Câblage push (ordre libre)** : vérifier si le push est déjà installé :
   ```bash
   test -f "<WEB_DIR>/src/server/push.ts" && grep -q "hypervibe:push" "<WEB_DIR>/src/server/push.ts" && echo push-present || echo push-absent
   ```
   - **push-present** → suivre `templates/notif-center/notify-push-block.ts` : ajouter l'import `sendPushToUser` en tête de `notify.ts` et remplacer la ligne marker `// hypervibe:notify-push` par `await sendPushToUser(db, userId, payload);`. (Idempotent : ne pas réinjecter si déjà là.) Ainsi une notif sonne la cloche **et** pousse sur le téléphone.
   - **push-absent** → ne rien injecter (le marker reste, prêt pour quand `/add-push-notification` sera lancé : c'est cette skill-là qui fera l'injection).

---

## Step 4 : Router tRPC

1. Copier `templates/notif-center/notifications-router.ts` vers `<WEB_DIR>/src/server/api/routers/notifications.ts`.
2. Wirer dans `appRouter` (`<WEB_DIR>/src/server/api/root.ts`) :
   ```ts
   import { notificationsRouter } from "~/server/api/routers/notifications";
   // dans createTRPCRouter({ ... }) :
   notifications: notificationsRouter,
   ```

---

## Step 5 : La cloche (UI)

1. Copier `templates/notif-center/notification-bell.tsx` vers `<WEB_DIR>/src/components/`. Adapter les couleurs (la pastille est `bg-red-500` par défaut ; tokens `border-border`/`bg-background`/`text-muted-foreground` à ajuster à la palette si besoin).
2. Monter `<NotificationBell />` dans le **header / la barre de navigation** des zones connectées. Repérer le composant header (`src/components/layout/header.tsx`, `navbar.tsx`, ou similaire) et le placer près des actions utilisateur (avatar, menu). Si l'emplacement n'est pas évident, demander à l'utilisateur où il veut la cloche.

---

## Step 6 : CLAUDE.md + vérification

1. Invoke `_update-claude-md` :
   - `stack` : `- **Centre de notifications** : table \`notification\`, cloche in-app (badge non-lues + liste), helper \`notifyUser\`.`
   - `conventions` : `- Notifier un utilisateur : \`notifyUser(db, userId, { title, body, url })\` depuis \`~/server/notify\` (persiste pour la cloche, et envoie un push si \`/add-push-notification\` est installé).`
2. `cd "<WEB_DIR>" && pnpm tsc --noEmit && pnpm lint`.

---

## Step 7 : Résumé + proposition croisée

Résumer :
- Une **cloche** est en place avec le compteur de non-lues et la liste des notifications.
- Pour créer une notification depuis le serveur : `await notifyUser(db, userId, { title, body, url })`.

**Proposer le push (si absent)** : vérifier `test -f "<WEB_DIR>/src/server/push.ts"`. Si absent, proposer via `AskUserQuestion` :

> Tu as maintenant la cloche **dans l'app**. Tu peux aussi ajouter les **notifications système** (push) : elles arrivent sur le téléphone de l'utilisateur **même quand l'app est fermée**, et apparaissent dans le centre de notifications de l'OS.
>
> La différence : la cloche est consultable dans ton app (historique, lu/non-lu) ; le push attire l'attention hors de l'app. Les deux se complètent, et `notifyUser` enverra automatiquement les deux.

- **Oui** → lancer `/add-push-notification` (qui détectera le centre et câblera l'envoi push dans `notifyUser`).
- **Non** → "Pas de souci, la cloche fonctionne seule. Tu pourras ajouter le push plus tard avec `/add-push-notification`."
