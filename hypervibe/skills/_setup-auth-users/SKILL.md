<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _setup-auth-users
description: Internal helper - sets up NextAuth in user-credentials mode (DB-backed email+password auth with signup, signin, account page with delete, and optional forgot/reset password if email is configured). Invoked by add-auth when the user chose the "system for users" option. Also offers OAuth add-ons (Google, GitHub) after the baseline is in place. Not meant to be invoked directly by users.
user-invocable: false
allowed-tools: Bash, Read, Write, Edit, Glob, Grep
---

# Setup Auth - User-credentials mode

Installe NextAuth en **mode users** : vrais comptes en DB, signup/signin/account avec delete, pages UI shadcn. Si email est configuré, ajoute aussi forgot-password et reset-password.

Le code déterministe (install deps, patch schema + Drizzle push, génération `auth.ts` / `password.ts` / tRPC router / API route / pages UI, patches `trpc.ts` pour ajouter `rateLimitedProcedure` + `protectedProcedure` si absents) est dans `scripts/setup-auth-users.mjs`. Cette SKILL gère uniquement le lancement du script, l'intégration optionnelle du UserMenu dans le layout (patch contextuel non-scriptable), CLAUDE.md, et le résumé final.

**Variables en entrée** (passées par `add-auth`) : `WEB_DIR`, `IS_MONOREPO`, `PROJECT_NAME`.

⚠️ **Fresh install only** - le script refuse si `src/server/auth.ts` existe déjà. Le cas "ajout users sur admin existant" est piloté par Claude depuis `add-auth` Step 0, PAS par cette skill.

## Public non-tech : règles de langage

Les utilisateurs peuvent être non-techniques. Dans tout ce que tu affiches : zéro jargon, pas de commandes à taper, langage métier. Ne mentionne jamais les noms de skills internes préfixées `_`.

---

## Step 1 - Lancer le script

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/setup-auth-users.mjs" \
  --name "<PROJECT_NAME>" \
  --web-dir "<WEB_DIR>"
```

Le script enchaîne 15 sous-étapes : preflight (refuse si `auth.ts` existe), détection email (via `_check-deps email`), install `next-auth@beta` + `@auth/drizzle-adapter`, génération AUTH_SECRET, patch schema (imports `text/integer/primaryKey/index` + `AdapterAccount` type, append 4 tables NextAuth + optionnel `password_reset_tokens` si email), drizzle-kit push, write `password.ts`, write `auth.ts` (marker `// hypervibe:auth-modes users`, `Session.user.id` non-nullable via module augmentation), création de `rate-limit.ts` + `rateLimitedProcedure` si absents (cas standalone), ajout de `protectedProcedure` à `trpc.ts` si absent, write tRPC router (variant choisi selon `emailOk` × provider : `auth-router.ts` / `auth-router-with-reset-resend.ts` / `auth-router-with-reset-brevo.ts`), register `authRouter` dans `root.ts`, write API route avec rate limiting, write pages (signin/signup/dashboard/account + forgot-password/reset-password si email), push AUTH_SECRET.

### Pendant l'exécution

Le script affiche en direct :
- `▸ <étape>` puis `✅ <résultat>` / `⚠️ <warning>` (notamment si `rate-limit.ts` est créé en standalone)
- À la fin, un **handoff banner** structuré (15/15 sous-étapes attendues)
- En dernière ligne sur succès, un objet JSON parseable :
  ```json
  {"success":true,"authMode":"users","emailReset":bool,"emailProvider":"resend|brevo|none","envVars":["AUTH_SECRET"]}
  ```

### Si succès

Capture `emailReset` et `emailProvider` du JSON pour le résumé. Passe au Step 2.

### Si échec

1. Lis l'erreur juste au-dessus du handoff banner.
2. Identifie l'étape failed (`❌ Failed at: <step>`). Ouvre `setup-auth-users.mjs` et regarde la fonction correspondante.
3. Diagnostique :
   - `preflight` failed → `auth.ts` existe (re-config) → revenir au menu Step 0 de `add-auth`. Ou collision sur un fichier UI / `password.ts` (delete manuellement si voulu).
   - `installDeps` failed → erreur pnpm/réseau → retry manuel : `cd <WEB_DIR> && pnpm add next-auth@beta @auth/drizzle-adapter`.
   - `patchSchema` failed → T3 a réorganisé le schema ou `createTable` introuvable → fix manuellement et relancer.
   - `pushSchema` failed → DATABASE_URL placeholder ou Neon down → fix `.env` puis `cd <WEB_DIR> && npx drizzle-kit push --force` à la main.
   - `writeAuthRouter` / `writeAuthTs` / autres `write*` failed → permission filesystem (rare).
   - `pushEnvVars` failed → tout le code est en place, seul AUTH_SECRET pas atterri → relancer manuellement avec la valeur visible dans les logs.
4. Continue manuellement.

---

## Step 2 - Intégrer un UserMenu dans le layout (best-effort, contextuel)

Le script génère 4 pages auth fonctionnelles (`/signin`, `/signup`, `/dashboard`, `/account`) mais ne peut PAS inférer où dans le layout afficher un menu user (avatar + lien dashboard / déconnexion) - la structure du `<header>` ou `<nav>` varie selon le projet.

Lis `<WEB_DIR>/src/app/layout.tsx` (ou `<WEB_DIR>/src/app/[locale]/layout.tsx` si i18n). Cherche un `<header>`, `<nav>`, ou un composant `Header.tsx` dédié. Si tu trouves un emplacement clair :

1. **Lis l'existant** pour comprendre le style (server vs client component, classes Tailwind utilisées, structure).
2. **Ajoute** un block au coin haut-droite qui affiche, selon `useSession()` :
   - **Non connecté** : 2 `<LinkButton>` discrets - "Se connecter" (`/signin`) + "Créer un compte" (`/signup`).
   - **Connecté** : un `<DropdownMenu>` shadcn avec avatar/initials, et 2 items : "Mon compte" (`/account`) + "Déconnexion" (déclenche `signOut` + redirect `/`).
3. **Vérifie le build** : `cd <WEB_DIR> && pnpm tsc --noEmit`.

Si le layout n'a pas de `<header>` ou si la structure n'est pas évidente, ne FORCE pas l'intégration. Mentionne juste dans le résumé final que les pages `/signin` et `/signup` existent et sont accessibles directement par URL - l'utilisateur pourra demander plus tard *"ajoute un menu de connexion dans mon header"* quand il aura un layout en place.

---

## Step 3 - Update CLAUDE.md

Invoke `_update-claude-md` avec :

- `stack`: `- **Auth**: NextAuth v5 (mode users - comptes email+pwd hashés scrypt en DB<{{LIST_OAUTH}}>)` (ajoute `, OAuth: Google` ou `, OAuth: GitHub` si appliqué via `add-google-auth` / `add-github-auth` plus tard ; sinon laisser sans le suffix)
- `conventions`:
  - `- Auth users: \`await auth()\` from \`~/server/auth\` pour la session. \`protectedProcedure\` dans tRPC pour les routes qui exigent un user connecté. \`session.user.id\` est garanti non-null grâce au module augmentation dans \`auth.ts\`.`
- `custom`:
  - heading: `## Authentification utilisateurs`
  - body :
    ```
    Les comptes utilisateurs sont stockés en DB (table `user`), avec le mot de passe en hash scrypt dans `password_hash`.

    Pages : `/signin`, `/signup`, `/dashboard` (landing post-signin), `/account` (suppression de compte).
    {{IF_EMAIL_OK}}Pages mot de passe oublié : `/forgot-password` + `/reset-password` (tokens hashés scrypt en table `password_reset_token`, expiration 1h, un seul usage).{{/IF_EMAIL_OK}}

    Router tRPC `auth` : `signup`, `deleteAccount`{{IF_EMAIL_OK}}, `requestPasswordReset`, `resetPassword`{{/IF_EMAIL_OK}}. Toutes rate-limitées par IP.

    Pour ajouter un user en direct (dépannage) : `printf '%s' "<password>" | node "<plugin>/scripts/hash-password.mjs"` (output = `salt:hash`), puis `INSERT INTO <prefix>_user (id, email, password_hash, name) VALUES (gen_random_uuid()::text, '<email>', '<salt:hash>', '<name>')`.
    ```
- `env-vars`:
  - `- \`AUTH_SECRET\` - NextAuth session secret`

(Substitue `{{IF_EMAIL_OK}}...{{/IF_EMAIL_OK}}` selon `emailReset` du JSON du Step 1 - si `false`, retire les segments entre les markers ; si `true`, garde le contenu sans les markers.)

---

## Step 4 - Résumé au user

Affiche (en adaptant selon `emailReset`) :

> ## ✅ L'authentification utilisateurs est en place
>
> Tes utilisateurs peuvent maintenant créer un compte et se connecter.
>
> **Pages prêtes à l'emploi** :
> - `/signup` - Inscription (email + mot de passe + nom optionnel)
> - `/signin` - Connexion
> - `/dashboard` - Page d'accueil après connexion
> - `/account` - Gestion du compte (déconnexion + suppression)
> {{IF_EMAIL_OK}}- `/forgot-password` - Demande de réinitialisation par email
> - `/reset-password` - Définit un nouveau mot de passe via le lien reçu par email{{/IF_EMAIL_OK}}
>
> **Sécurité** :
> - Mots de passe hashés en scrypt (jamais stockés en clair).
> - Rate limiting sur signin, signup{{IF_EMAIL_OK}}, et les flows reset password{{/IF_EMAIL_OK}}.
> - Anti-énumération sur signup / forgot-password (impossible de découvrir si un email existe déjà).
>
> **Côté code** :
> - Pour protéger une page server : `const session = await auth(); if (!session?.user) redirect("/signin")`.
> - Pour une route tRPC qui exige un user connecté : utiliser `protectedProcedure` au lieu de `publicProcedure`.
>
> {{IF_NOT_EMAIL_OK}}**Le flow "mot de passe oublié" est désactivé** parce qu'aucun service email n'est configuré. Si tu veux l'activer, dis-moi *"configure les emails"* (lance `/add-email`) puis *"active le mot de passe oublié"* - je mettrai à jour les routes et créerai les pages.{{/IF_NOT_EMAIL_OK}}
>
> {{IF_USER_MENU_NOT_INTEGRATED}}**Note** : le menu de connexion n'est pas encore visible dans le header de ton site (la structure de ton layout ne le permettait pas automatiquement). Quand tu seras prêt, dis-moi *"ajoute un menu de connexion dans mon header"*.{{/IF_USER_MENU_NOT_INTEGRATED}}

Si des warnings ont été remontés par le script (ex: `rate-limit.ts` créé en standalone), mentionne-les ici.

---

## Step 5 - OAuth (proposition optionnelle)

Maintenant que la baseline credentials est en place, propose à l'user d'ajouter Google et/ou GitHub OAuth comme méthodes additionnelles. Le Drizzle adapter est déjà wiré, donc ajouter un OAuth provider ne nécessite plus de migration de schéma.

> ## 🔌 Tu veux ajouter une connexion Google ou GitHub en plus ?
>
> Tes utilisateurs auront le choix entre se connecter par email/mot de passe ou via leur compte Google/GitHub. C'est très utilisé et ça réduit la friction au signup.
>
> - **Google** - la plus universelle. Demande-moi *"ajoute Google OAuth"* (ou lance `/add-google-auth`).
> - **GitHub** - plutôt pour des apps techniques (devs). *"ajoute GitHub OAuth"* (ou `/add-github-auth`).
> - **Aucun pour l'instant** - pas de souci, tu pourras l'ajouter plus tard.

N'invoque pas les skills d'OAuth toi-même - laisse l'user décider explicitement.
