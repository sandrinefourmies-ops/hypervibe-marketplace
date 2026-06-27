<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-push-notification
description: Ajoute les notifications push (Web Push) à une app Next.js. Génère les clés VAPID, crée la table des abonnements, étend le service worker de la PWA avec les handlers push, et pose le bouton "Activer les notifications" côté utilisateur + un helper d'envoi côté serveur. DÉPEND de /add-pwa (le push web a besoin du service worker installé par la PWA) : si l'app n'est pas une PWA, la skill l'explique et propose de la transformer en PWA d'abord. Dépend aussi de /add-db et de /add-auth (mode users).
argument-hint: ""
---

# Add Push Notification : Web Push (PWA)

Tu ajoutes les **notifications push** à l'app du projet courant : l'utilisateur peut activer les notifications sur son appareil, et le serveur peut lui en envoyer même quand l'app est fermée. Tu parles en français.

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` : décris en langage simple.

## Public non-tech : règles de langage

Zéro jargon gratuit. "Push" = "des notifications qui arrivent sur le téléphone même quand l'app est fermée". "VAPID" = "une clé de signature qui prouve que c'est bien ton serveur qui envoie la notif". Pas de commandes à taper par l'utilisateur.

---

## Step 0 : Re-run ? (idempotence)

Détecter si le push est déjà posé : marker `hypervibe:push` en tête de `<WEB_DIR>/src/server/push.ts`.

```bash
test -f "<WEB_DIR>/src/server/push.ts" && grep -q "hypervibe:push" "<WEB_DIR>/src/server/push.ts" && echo present || echo absent
```

- **present** → menu : (1) réinstaller le bouton d'activation, (2) régénérer les clés VAPID (⚠️ invalide les abonnements existants), (3) renvoyer une notif de test. Traiter puis sauter au résumé.
- **absent** → Step 1.

---

## Step 1 : Prérequis (l'ordre compte)

Chemin templates/scripts : `${CLAUDE_SKILL_DIR}/../../templates/push/` et `${CLAUDE_SKILL_DIR}/../../scripts/`.

1. **Detect project root** : invoke `_detect-project-root` → `WEB_DIR`, `IS_MONOREPO`, `IS_NEXTJS`. Abort si pas Next.js.

2. **PWA présente ? (dépendance dure)**

   ```bash
   test -f "<WEB_DIR>/src/app/manifest.ts" && grep -q "hypervibe:pwa" "<WEB_DIR>/src/app/manifest.ts" \
     && test -f "<WEB_DIR>/src/app/sw.ts" && echo pwa-ok || echo pwa-missing
   ```

   - **pwa-ok** → continuer.
   - **pwa-missing** → **expliquer puis proposer**, via `AskUserQuestion` :

     > Les notifications push ne sont **pas possibles tant que ton app n'est pas une PWA** (une app installable). C'est le composant invisible de la PWA, le "service worker", qui reçoit les notifications et les affiche, même quand l'app est fermée. Sans lui, il n'y a aucun moyen technique de pousser une notification.
     >
     > Je peux **transformer ton app en PWA maintenant** (installable + cache hors-ligne), puis enchaîner sur les notifications. C'est rapide et sans risque.

     Options :
     - **Oui, transforme mon app en PWA** → lancer la skill `/add-pwa`, puis **re-tester** le marker ci-dessus. Une fois `pwa-ok`, continuer.
     - **Non, pas maintenant** → s'arrêter proprement : "Pas de souci. Relance `/add-push-notification` quand tu voudras, je te reproposerai d'installer la PWA d'abord."

3. **Base de données** : invoke `_check-deps db`. Si `db_ok = false`, proposer `/add-db` (les abonnements push se stockent en base), puis re-check.

4. **Auth en mode users** : lire `<WEB_DIR>/src/server/auth.ts` et chercher le marker `// hypervibe:auth-modes`. S'il ne contient pas `users`, proposer `/add-auth` (mode users) : un abonnement push est rattaché à un utilisateur connecté. Une fois posé, revenir ici.

---

## Step 2 : Installer web-push

```bash
pnpm add web-push
pnpm add -D @types/web-push
```

---

## Step 3 : Clés VAPID (secrets propres au projet)

Vérifier d'abord si elles existent déjà dans l'environnement (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`) : si oui, ne pas régénérer (ça invaliderait les abonnements). Sinon, générer :

```bash
cd "<WEB_DIR>" && node "${CLAUDE_SKILL_DIR}/../../scripts/generate-vapid-keys.mjs"
```

Le script renvoie `{ "publicKey": "...", "privateKey": "..." }`. Pousser les 3 variables via `_push-env-vars` (`.env` local + Vercel) :
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY=<publicKey>`
- `VAPID_PRIVATE_KEY=<privateKey>`
- `VAPID_SUBJECT=mailto:<email de contact du projet>` (lire `BREVO_SENDER_EMAIL` / `ADMIN_EMAIL` / le domaine du projet ; défaut `mailto:contact@<domaine>`).

Ce sont des secrets **propres au projet** (comme `AUTH_SECRET`) : ils vont dans `.env` + Vercel, **jamais** dans le coffre global.

---

## Step 4 : Table des abonnements

1. Insérer le contenu de `templates/push/schema-snippet.ts` dans le schéma Drizzle (`<WEB_DIR>/src/server/db/schema.ts`, ou `packages/db/src/schema.ts` en monorepo), après la table `users`. Vérifier que les imports utilisés (`index`, `text`, `timestamp`, `sql`, `createTable`, `users`) sont présents (les ajouter sinon). Adapter `createTable` aux conventions du projet si le helper a un autre nom.
2. Pousser le schéma :
   ```bash
   cd "<WEB_DIR>" && pnpm db:push
   ```

---

## Step 5 : Étendre le service worker (le coeur de la dépendance)

Insérer les handlers push dans le service worker créé par `/add-pwa`. Lire `templates/push/sw-push-handlers.ts`, remplacer `__APP_NAME__`, et insérer son contenu dans `<WEB_DIR>/src/app/sw.ts` **juste après** la ligne marker `// hypervibe:push-handlers`.

**Idempotence** : si `src/app/sw.ts` contient déjà un `addEventListener("push"`, ne pas réinsérer.

(Le `public/sw.js` se régénère au prochain build : en dev le SW est désactivé, donc les push ne s'observent qu'après déploiement.)

---

## Step 6 : Serveur (helper d'envoi + router tRPC)

1. Copier `templates/push/server-push.ts` vers `<WEB_DIR>/src/server/push.ts`. Remplacer `__VAPID_SUBJECT__` par le `mailto:` du Step 3. Le template contient déjà le marker `// hypervibe:push` en première ligne (détection au Step 0 et par `/add-notification-center`) : **le conserver**.
2. Copier `templates/push/push-router.ts` vers `<WEB_DIR>/src/server/api/routers/push.ts`.
3. Wirer le router dans `appRouter` (`<WEB_DIR>/src/server/api/root.ts`) :
   ```ts
   import { pushRouter } from "~/server/api/routers/push";
   // dans createTRPCRouter({ ... }) :
   push: pushRouter,
   ```
4. **Câblage du centre de notifications (ordre libre)** : vérifier si le centre in-app est déjà installé :
   ```bash
   test -f "<WEB_DIR>/src/server/notify.ts" && grep -q "hypervibe:notification-center" "<WEB_DIR>/src/server/notify.ts" && echo center-present || echo center-absent
   ```
   - **center-present** → suivre `templates/notif-center/notify-push-block.ts` : ajouter l'import `sendPushToUser` en tête de `notify.ts` et remplacer la ligne marker `// hypervibe:notify-push` par `await sendPushToUser(db, userId, payload);` (idempotent). Ainsi `notifyUser` sonne la cloche **et** pousse sur le téléphone.
   - **center-absent** → ne rien faire ici (proposé au Step 9).

Pour envoyer un push depuis n'importe où côté serveur :
`await sendPushToUser(db, userId, { title: "...", body: "...", url: "/..." })`.
(Si le centre in-app est présent, préférer `notifyUser(...)` qui fait les deux.)

---

## Step 7 : Bouton "Activer les notifications" (côté utilisateur)

1. Copier `templates/push/enable-notifications.tsx` vers `<WEB_DIR>/src/components/`.
2. **Toasts** : le template utilise `sonner`. Si le projet n'a pas `sonner` ni `<Toaster />` monté, soit l'installer (`pnpm add sonner` + monter `<Toaster />` dans le layout), soit remplacer les `toast.*` par un retour visuel simple (state local + message). Adapter aussi les couleurs à la palette.
3. Monter `<EnableNotifications />` dans une **zone connectée** (page compte, dashboard, réglages). Demander à l'utilisateur où il veut le bouton si l'emplacement n'est pas évident, ou le poser sur la page compte par défaut.

---

## Step 8 : CLAUDE.md + vérification

1. Invoke `_update-claude-md` :
   - `stack` : `- **Push** : Web Push (web-push + VAPID), abonnements en table \`push_subscription\`, handlers dans le service worker.`
   - `env-vars` : `- \`NEXT_PUBLIC_VAPID_PUBLIC_KEY\` / \`VAPID_PRIVATE_KEY\` / \`VAPID_SUBJECT\` : clés Web Push (VAPID)`
   - `conventions` : `- Envoyer une notif : \`sendPushToUser(db, userId, { title, body, url })\` depuis \`~/server/push\`.`
2. Vérifier :
   ```bash
   cd "<WEB_DIR>" && pnpm tsc --noEmit && pnpm lint
   ```

---

## Step 9 : Résumé + caveat iOS

- Les utilisateurs peuvent activer les notifications depuis le bouton, et le serveur peut leur en envoyer via `sendPushToUser`.
- **Caveat iOS (important, à dire à l'utilisateur)** : sur iPhone/iPad, le push web ne marche **que si l'app a été installée à l'écran d'accueil** (PWA, iOS 16.4+), et l'activation doit être déclenchée par un geste de l'utilisateur (le bouton). C'est une contrainte d'Apple, pas un bug.
- **À tester après déploiement** : installer l'app sur mobile, cliquer "Activer les notifications", puis déclencher un envoi de test.
- Sans déploiement, rien à observer : le service worker est désactivé en dev.

### Proposition croisée : centre de notifications in-app (si absent)

Vérifier `test -f "<WEB_DIR>/src/server/notify.ts"`. Si absent, proposer via `AskUserQuestion` :

> Tu as maintenant les notifications **système** (push) : elles arrivent sur le téléphone, même app fermée. Tu peux aussi ajouter un **centre de notifications dans l'app** : une cloche avec une pastille du nombre de non-lues et la liste des notifications, consultable à tout moment.
>
> La différence : le push attire l'attention **hors** de l'app (et disparaît) ; la cloche garde un **historique consultable dedans** (lu/non-lu). Les deux se complètent, et un seul appel `notifyUser` enverra les deux.

- **Oui** → lancer `/add-notification-center` (qui détectera le push et câblera l'envoi push dans `notifyUser`).
- **Non** → "Pas de souci. Tu pourras l'ajouter plus tard avec `/add-notification-center`."
