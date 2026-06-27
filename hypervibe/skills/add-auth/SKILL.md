<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-auth
description: Add NextAuth (Auth.js) authentication to an existing T3 project. One structured question decides the mode - admin (fixed login in env vars) or users (DB-backed email+password with signup, signin, account page, delete account, and optional forgot-password if email is configured). OAuth providers (Google, GitHub) are offered as optional add-ons AFTER the user-credentials baseline, never as a replacement. This skill is an orchestrator - it delegates the actual implementation to `_setup-auth-admin` or `_setup-auth-users` depending on the chosen mode.
argument-hint: "[mode: admin | users]"
---

# Add Auth - Orchestrator

Orchestrateur léger. Détecte l'état actuel via le marker `// hypervibe:auth-modes <list>` en haut de `src/server/auth.ts`, propose un menu contextuel selon ce qui est déjà installé, et délègue à la bonne sub-skill (`_setup-auth-admin` / `_setup-auth-users`) pour les fresh installs. Pour les UPGRADES (ajouter le second mode quand un existe déjà), Claude pilote l'édition contextuelle de `auth.ts` lui-même - voir Section UPGRADE.

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

## Public non-tech : règles de langage

Zéro jargon gratuit, pas de commandes à taper, choix en langage naturel.

---

## Step 0 - Détecter l'état actuel et menu contextuel

Lis le marker dans `src/server/auth.ts` :

```bash
if [ -f "<WEB_DIR>/src/server/auth.ts" ]; then
  grep -E "^// hypervibe:auth-modes" "<WEB_DIR>/src/server/auth.ts" | head -1
fi
```

Parse :
- Pas de fichier OU pas de marker → `existing_modes = []`
- `// hypervibe:auth-modes admin` → `["admin"]`
- `// hypervibe:auth-modes users` → `["users"]`
- `// hypervibe:auth-modes admin, users` → `["admin","users"]`
- `auth.ts` présent SANS marker → `["unknown"]`

### Cas `[]` → fresh install

Pas de menu. Saute au **Step 1**.

### Cas `["admin"]` → menu

> ## 🔐 Le login admin est déjà en place
> 1. **Ajouter aussi un système d'inscription pour mes utilisateurs** (les deux coexistent)
> 2. **Changer le mot de passe admin**
> 3. **Tout refaire à zéro** (supprime auth.ts/password.ts/route.ts + AUTH_SECRET/ADMIN_* avant)
> 4. **Autre chose**

| Choix | Action |
|---|---|
| 1 | Section UPGRADE - Cas A. |
| 2 | `node "${CLAUDE_SKILL_DIR}/../../scripts/hash-password.mjs" --generate --length 24 --format alphanumeric` → push `ADMIN_PASSWORD_HASH_PROD` via `_push-env-vars --target=production,preview`, afficher le `password=` UNE fois au user. |
| 3 | Lister fichiers à supprimer manuellement, puis demander de relancer. |
| 4 | Demander précisions. |

### Cas `["users"]` → menu

> ## 🔐 L'inscription utilisateurs est déjà en place
> 1. **Ajouter aussi un login admin séparé**
> 2. **Ajouter une connexion Google**
> 3. **Ajouter une connexion GitHub**
> 4. **Activer la réinitialisation de mot de passe** (forgot-password - uniquement si email configuré)
> 5. **Tout refaire à zéro**
> 6. **Autre chose**

| Choix | Action |
|---|---|
| 1 | Section UPGRADE - Cas B. |
| 2 | Invoke `add-google-auth`. |
| 3 | Invoke `add-github-auth`. |
| 4 | `_check-deps email` ; si OK, Section UPGRADE - Cas C. Sinon orienter vers `/add-email`. |
| 5 | Lister fichiers à supprimer (auth.ts, password.ts, router auth, pages /signin /signup /dashboard /account, tables NextAuth en DB). |
| 6 | Demander précisions. |

### Cas `["admin","users"]` → menu

> ## 🔐 Tu as les DEUX modes (admin + utilisateurs)
> 1. **Changer le mot de passe admin** (idem cas admin choix 2)
> 2. **Ajouter Google** (idem cas users choix 2)
> 3. **Ajouter GitHub** (idem cas users choix 3)
> 4. **Activer reset password** (idem cas users choix 4)
> 5. **Désinstaller un mode** - destructif, demander confirmation explicite et orienter manuellement
> 6. **Autre chose**

### Cas `["unknown"]` → auth pré-existante non reconnue

> ⚠️ Tu as déjà un `src/server/auth.ts` mais je ne reconnais pas son origine (pas de marker hypervibe). Trois options : (1) tu me dis ce que tu veux faire et je te guide manuellement ; (2) tu confirmes que je peux écraser et tout refaire ; (3) on arrête.

---

## Step 1 - Choisir le mode (fresh install uniquement)

Si appelée depuis `/bootstrap`, le mode est déjà choisi → skip à Step 2. Si standalone avec arg explicite (`admin` / `users`), utilise-le. Sinon AskUserQuestion :

> **Ton projet a besoin de quel type d'authentification ?**
> - **Juste une interface admin protégée** (toi seul te connectes - gestion de contenu, admin de site)
> - **Un système pour tes utilisateurs** (les visiteurs créent un compte et se connectent)

→ `auth_mode = admin-credentials` ou `user-credentials`.

**Pourquoi email+pwd est le socle quand il y a des users ?** Seul système 0-config qui marche partout. OAuth (Google, GitHub) est une commodité ajoutée par-dessus, jamais en remplacement.

---

## Step 2 - Prerequisites (fresh install uniquement)

Invoke `_detect-project-root` → `PROJECT_NAME`, `WEB_DIR`, `IS_MONOREPO`, `IS_NEXTJS`. Abort si pas Next.js.

Si `auth_mode = user-credentials` : `_check-deps db` → si `db_ok = false`, proposer `/add-db` puis re-check.

---

## Step 3 - Déléguer à la sub-skill (fresh install)

- `auth_mode = admin-credentials` → invoke `_setup-auth-admin` avec `WEB_DIR`, `IS_MONOREPO`, `PROJECT_NAME`.
- `auth_mode = user-credentials` → invoke `_setup-auth-users`.

La sub-skill gère script + UserMenu (mode users) + CLAUDE.md + résumé. Quand elle rend la main, terminé - l'orchestrateur n'a rien à ajouter.

---

## Section UPGRADE - Ajouter un mode (Claude pilote, pas de script)

Pas de script - le risque de corrompre `auth.ts` existant est trop élevé. Claude lit l'existant, lit les templates de référence dans `templates/auth/`, et patche contextuellement. Vérifie `pnpm tsc --noEmit` à la fin pour valider.

### Cas A - Ajouter `users` sur `admin` existant

Templates de référence : `templates/auth/users/{auth.ts, password.ts, schema-additions.ts, schema-additions-reset-tokens.ts, auth-router*.ts, route.ts, pages/*.tsx}`.

Étapes (toutes pilotées par Claude) :

1. `_check-deps db` (DB requise) ; `_check-deps email` (optionnel pour reset).
2. **Build le `auth.ts` hybride** : marker → `// hypervibe:auth-modes admin, users`. Importe `DrizzleAdapter`, schema tables, `eq`, `db`. Module augmentation `Session.user.id`. `authorize()` : path admin EN PREMIER (check `email === ADMIN_USERNAME`, `getAdminPasswordHash`), path users EN FALLBACK (`db.query.users.findFirst` → `verifyPassword`). Garde `isAdmin()`. Ajoute callbacks jwt/session.
3. **Étendre `password.ts`** : ajouter `hashPassword()` (depuis template users). Garder `getAdminPasswordHash` + `verifyPassword`.
4. **Patch schema.ts** - comme le fait `setup-auth-users.mjs` step `patchSchema` : ajouter imports manquants (`text, integer, primaryKey, index, timestamp` pg-core, `sql` drizzle-orm, `AdapterAccount` type next-auth/adapters), append les 4 tables NextAuth (+ `password_reset_tokens` si email_ok).
5. **`pnpm db:push`** (ou `--force`).
6. **Patch trpc.ts** - ajouter `protectedProcedure` (et `rateLimitedProcedure` si absent). S'inspirer de `setup-auth-users.mjs` step `addProtectedProcedure`.
7. **Créer `src/server/api/routers/auth.ts`** depuis le bon template (`auth-router.ts` ou `auth-router-with-reset-{provider}.ts`).
8. **Register dans `root.ts`** : import + `auth: authRouter,`.
9. **Créer `src/app/api/auth/[...nextauth]/route.ts`** depuis le template (admin et users sont identiques).
10. **Créer les 4 pages users** : signin (avec `FORGOT_PASSWORD_LINK` substitué), signup, dashboard, account (+ forgot/reset si email_ok).
11. **Patch `layout.tsx`** pour le user-menu (best-effort, comme `_setup-auth-users` Step 2).
12. **Update CLAUDE.md** - ajouter les sections users en plus des sections admin déjà présentes.
13. **`pnpm tsc --noEmit`** - vérifier qu'on compile.
14. **Résumé** : "L'inscription utilisateurs a été ajoutée en plus du login admin. Le login admin continue de fonctionner et a la priorité dans l'authorize callback."

### Cas B - Ajouter `admin` sur `users` existant

Templates de référence : `templates/auth/admin/{auth.ts, password.ts}` (pour les snippets à intégrer).

1. **Hash passwords** : DEV via stdin (`printf '%s' "Admin1234!" | node "<path>/hash-password.mjs"`), PROD via `--generate --length 24 --format alphanumeric`. Capture `password=` et `hash=`.
2. **Push env vars** : `_push-env-vars --target=all ADMIN_USERNAME=admin ADMIN_PASSWORD_HASH_DEV=<dev> ADMIN_PASSWORD_HASH_PROD=<prod>`.
3. **Étendre `password.ts`** - ajouter `getAdminPasswordHash()` depuis le template admin. Garder `hashPassword` + `verifyPassword`.
4. **Patch `auth.ts`** : marker → `// hypervibe:auth-modes admin, users`. Import `getAdminPasswordHash` depuis `~/lib/password`. Dans `authorize()`, AVANT le DB lookup, ajouter le path admin :
   ```ts
   if (process.env.ADMIN_USERNAME && email === process.env.ADMIN_USERNAME) {
     const hash = getAdminPasswordHash();
     if (await verifyPassword(password, hash)) return { id: "admin", email, name: "Admin" };
     return null;
   }
   ```
   Ajouter `export async function isAdmin() { return (await auth())?.user?.id === "admin"; }`.
5. **Update CLAUDE.md** - ajouter la section admin en plus des sections users.
6. **`pnpm tsc --noEmit`** - vérifier.
7. **Résumé** : afficher le PROD password UNE fois (jamais sur disque), expliquer la coexistence dans authorize.

### Cas C - Activer reset password sur `users` existant (email déjà OK)

1. **Append `password_reset_tokens`** à schema.ts depuis `templates/auth/users/schema-additions-reset-tokens.ts`.
2. **`pnpm db:push`**.
3. **Remplacer `src/server/api/routers/auth.ts`** par le template `auth-router-with-reset-{resend,brevo}.ts` (selon provider détecté).
4. **Créer `/forgot-password/page.tsx` et `/reset-password/page.tsx`** depuis les templates.
5. **Patch signin.tsx** : remplacer `<span></span>` (placeholder du `FORGOT_PASSWORD_LINK`) par le `<Link href="/forgot-password" ...>Mot de passe oublié ?</Link>`.
6. **Update CLAUDE.md** - ajouter la mention reset.
7. **`pnpm tsc --noEmit`** + résumé.
