<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _setup-auth-admin
description: Internal helper - sets up NextAuth in admin-credentials mode (fixed login via env vars, no DB, no OAuth). Invoked by add-auth when the user chose the "admin-only interface" option. Installs NextAuth core, configures the CredentialsProvider with a single hardcoded admin, generates dev + prod password hashes, adds rate limiting on login, and pushes env vars. Not meant to be invoked directly by users.
user-invocable: false
allowed-tools: Bash, Read, Write, Edit, Glob, Grep
---

# Setup Auth - Admin-credentials mode

Installe NextAuth en **mode admin** : un seul compte admin dont les credentials vivent dans les env vars (pas de DB). Invoquée par `add-auth` quand l'user a choisi "Juste une interface admin protégée".

Le code déterministe (install, génération de l'AUTH_SECRET, hashes dev+prod, scaffold `auth.ts` / `password.ts` / API route, scaffold pages `/admin/signin` + `/admin` (protected route group), push env vars) est dans `scripts/setup-auth-admin.mjs`. Cette SKILL gère uniquement le pré-flight (passé par `add-auth`), l'invocation du script, et la communication post-script (display du prod password une fois + CLAUDE.md).

**Variables en entrée** (passées par `add-auth`) : `WEB_DIR`, `IS_MONOREPO`, `PROJECT_NAME`.

⚠️ **Fresh install only** - le script refuse si `src/server/auth.ts` existe déjà. Le cas "ajout admin sur users-credentials existant" est piloté par Claude depuis `add-auth` Step 0, PAS par cette skill.

## Public non-tech : règles de langage

Les utilisateurs peuvent être non-techniques. Dans tout ce que tu affiches : zéro jargon, pas de commandes à taper, langage métier. Ne mentionne jamais les noms de skills internes préfixées `_`.

---

## Step 1 - Lancer le script

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/setup-auth-admin.mjs" \
  --name "<PROJECT_NAME>" \
  --web-dir "<WEB_DIR>"
```

Le script enchaîne 9 sous-étapes : preflight, install next-auth@beta, génération AUTH_SECRET, hash dev (`Admin1234!`) + génération prod (24 chars alphanumériques) + hash, write `src/lib/password.ts`, write `src/server/auth.ts` (marker `// hypervibe:auth-modes admin`), write API route avec rate limiting, write admin pages (`src/app/admin/signin/page.tsx` + `src/app/admin/(protected)/{layout,page}.tsx` - route group qui isole le gate du signin pour éviter la boucle de redirection), push env vars (AUTH_SECRET, ADMIN_USERNAME, ADMIN_PASSWORD_HASH_DEV, ADMIN_PASSWORD_HASH_PROD, target=all).

### Pendant l'exécution

Le script affiche en direct :
- `▸ <étape>` quand il commence chaque sous-étape
- `✅ <résultat>` à la fin
- `⚠️ <warning>` (notamment si `src/lib/rate-limit.ts` absent - bootstrap est censé le créer ; le warning est non-bloquant mais le build TS échouera tant que `rate-limit.ts` n'existe pas)
- À la fin, un **handoff banner** structuré
- En dernière ligne sur succès, un objet JSON parseable :
  ```json
  {"success":true,"authMode":"admin","prodPassword":"<plain-24-chars>","envVars":["AUTH_SECRET","ADMIN_USERNAME","ADMIN_PASSWORD_HASH_DEV","ADMIN_PASSWORD_HASH_PROD"]}
  ```

⚠️ Le `prodPassword` est **sensible** : il n'est stocké nulle part (seul le hash l'est). Tu DOIS l'afficher UNE fois à l'utilisateur dans le résumé (Step 3) et plus jamais le réutiliser ensuite.

### Si succès

Marque l'étape ✅, capture `prodPassword` depuis le JSON, et passe au Step 2.

### Si échec

1. Lis l'erreur juste au-dessus du handoff banner.
2. Identifie l'étape failed (`❌ Failed at: <step>`). Le nom mappe 1:1 sur une fonction du script - ouvre `setup-auth-admin.mjs` et regarde la fonction.
3. Diagnostique :
   - `preflight` failed → généralement `src/server/auth.ts` existe déjà (re-config), ou une des pages `src/app/admin/signin/page.tsx` / `src/app/admin/(protected)/{layout,page}.tsx` existe déjà → revenir au menu Step 0 de `add-auth`. Ou `package.json` manquant / pas de Next.js.
   - `installNextAuth` failed → erreur pnpm / réseau → retry manuel.
   - `hashPasswords` failed → souvent `hash-password.mjs` introuvable (sibling script absent) ou Node trop vieux. Diagnose avec `node "$CLAUDE_SKILL_DIR/../../scripts/hash-password.mjs" --help`.
   - `writeAuthTs` / `writePasswordTs` / `writeApiRoute` / `writeAdminPages` failed → permission filesystem (rare) ou template manquant.
   - `pushEnvVars` failed → tout le code est en place, seules les env vars n'ont pas atterri → relancer `_push-env-vars` à la main avec les valeurs visibles dans les logs.
4. Continue manuellement les étapes restantes.

---

## Step 2 - Update CLAUDE.md

Invoke `_update-claude-md` avec :

- `stack`: `- **Auth**: NextAuth v5 (mode admin - compte unique via env vars)`
- `conventions`:
  - `- Auth admin: \`await isAdmin()\` from \`~/server/auth\` pour vérifier l'accès. Session via \`await auth()\`.`
  - `- **Structure admin** : route group \`src/app/admin/(protected)/\` qui contient les pages à protéger (gate dans son \`layout.tsx\` via \`if (!await isAdmin()) redirect("/admin/signin?callbackUrl=/admin")\`). \`src/app/admin/signin/page.tsx\` reste hors du groupe pour éviter la boucle de redirection. Toute nouvelle page admin va dans \`(protected)/\`. Ne JAMAIS ajouter de gate dans \`app/admin/layout.tsx\` (ce layout englobe aussi signin → boucle infinie).`
- `custom`:
  - heading: `## Changer le mot de passe admin en production`
  - body :
    ```
    L'auth admin utilise `ADMIN_PASSWORD_HASH_DEV` (dev) et `ADMIN_PASSWORD_HASH_PROD` (prod), sélection via NODE_ENV.
    Pour changer : `printf '%s' "<nouveau-password>" | node "<path>/scripts/hash-password.mjs"` (output = `salt:hash`), puis `_push-env-vars ADMIN_PASSWORD_HASH_PROD=<salt:hash>`.
    Pour générer un nouveau password aléatoire ET le hasher : `node "<path>/scripts/hash-password.mjs" --generate --length 24 --format alphanumeric` (sortie 2 lignes : `password=<plain>` + `hash=<salt:hash>`).
    ```
- `env-vars`:
  - `- \`AUTH_SECRET\` - NextAuth session secret`
  - `- \`ADMIN_USERNAME\` - admin login name (default: admin)`
  - `- \`ADMIN_PASSWORD_HASH_DEV\` - scrypt hash of the dev admin password (Admin1234!)`
  - `- \`ADMIN_PASSWORD_HASH_PROD\` - scrypt hash of the prod admin password (unique per project)`

---

## Step 3 - Résumé au user

Affiche exactement (en remplaçant `<PROD_PASSWORD>` par la valeur lue depuis le JSON `prodPassword` du Step 1) :

> ## ✅ Ton interface admin est prête
>
> Tu es le seul à pouvoir t'y connecter. Voici tes identifiants :
>
> **En local (sur ton ordi pendant le développement)** :
> - Identifiant : `admin`
> - Mot de passe : `Admin1234!`
>
> **En production (sur ton site en ligne)** :
> - Identifiant : `admin`
> - Mot de passe : `<PROD_PASSWORD>`
>
> ⚠️ **Sauvegarde le mot de passe de production dans ton gestionnaire de mots de passe tout de suite** - il n'est stocké nulle part ailleurs, seul un hash (version illisible) est conservé. Si tu le perds, il faudra en générer un nouveau.
>
> **Comment t'en servir** : va sur `/admin/signin` et connecte-toi. Tu seras redirigé vers `/admin`, ton espace admin (qui contient pour l'instant juste un message de bienvenue et un bouton de déconnexion). Demande-moi quand tu veux *"ajoute une page admin pour gérer X"* - je créerai les pages directement dans le bon dossier (`src/app/admin/(protected)/...`) avec la protection déjà en place.

Si le script a remonté des warnings (ex: `rate-limit.ts` absent), mentionne-le ici.

**Ne réutilise plus la valeur de `<PROD_PASSWORD>`** après cet affichage. Elle disparaît de ton contexte mémoire dès cette étape.
