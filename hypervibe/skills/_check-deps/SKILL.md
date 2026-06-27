<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _check-deps
description: Internal helper to check project dependencies (DB, email, etc.) with robust heuristics that don't fall for T3 bootstrap placeholders or localhost defaults. Delegates to bundled scripts/check-deps.mjs. Returns JSON. Triggered by add-auth, add-backup-db, and any skill that needs to verify a real cloud dependency is wired up. Not meant to be invoked directly by users.
user-invocable: false
allowed-tools: Bash
---

# Check Deps - Internal helper

Check if a project has real cloud dependencies wired up (not just T3 defaults / placeholders). Delegates to a bundled Node script - never reimplement the checks inline.

## Env files read

The script merges all Next.js-style env files found at the cwd, with Next.js precedence (later overrides earlier) :

1. `.env`
2. `.env.development`
3. `.env.development.local`
4. `.env.local`

So a var set in **any** of these is detected - critical since some projects put `DATABASE_URL` in `.env.local` only.

## Invocation

From the project root :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" <check1> [<check2> ...] [--include-vercel]
```

Output : JSON on stdout. Exit code is always 0 - parse the JSON to get per-check `ok` + `reason`.

### Flag `--include-vercel`

Opt-in : fait un `vercel env pull` sur l'environnement `production` et **merge les vars Vercel par-dessus les vars locales** (Vercel gagne en cas de conflit). Utile pour les checks de type "est-ce que la prod est correctement configurée ?" (ex: `/security`, `/clean`).

Prérequis : projet linké à Vercel (`.vercel/project.json` présent) et Vercel CLI installée.

Coût : ~2 secondes de network call. N'utiliser que quand la source Vercel compte.

Si `--include-vercel` est passé, la sortie JSON inclut une clé `_meta` avec :
- `sources: ["local", "vercel-production"]` si le pull a réussi, sinon `["local"]` seulement
- `vercelPull.keys` : liste des **noms** de vars récupérées depuis Vercel (jamais les valeurs - pas de fuite de secrets dans la sortie)

## Supported checks

### `db` - real cloud DB wired up

`ok: true` si et seulement si :
1. `DATABASE_URL` est présent dans `.env`
2. Sa valeur ne matche AUCUN des patterns disqualifiants (case-insensitive) :
   - `@localhost:` (pointe sur le local)
   - `@127.0.0.1:` (idem)
   - `placeholder` (le mot, où qu'il soit)
   - `//postgres:postgres@` (duo typique T3/Docker default)
   - `YOUR_DB` (marker de `.env.example`)
   - `^file:` (SQLite local, pas une DB cloud)
3. Un `drizzle.config.ts` ou `.js` existe à la racine, dans `apps/web/`, ou dans `packages/db/`

Fields returned : `{ ok, reason, host?, drizzleConfig? }`.

### `email` - Resend ou Brevo configuré

`ok: true` si `RESEND_API_KEY` OU `BREVO_API_KEY` est présente dans `.env` ET ne matche pas un pattern de placeholder (vide, `placeholder`, `your_api_key`, `xxx...`, `re_your...`, `xkeysib-your...`).

Fields returned : `{ ok, provider: "resend"|"brevo"|null, reason }`.

### `auth` - NextAuth / auth lib installé & configuré

`ok: true` si :
1. Un fichier auth existe à l'un de ces emplacements (au niveau racine OU préfixé par `apps/web/`) : `src/server/auth.ts`, `src/server/auth/index.ts`, `src/server/auth.config.ts`, `src/lib/auth.ts`, `src/lib/auth/index.ts`, `src/auth.ts`, `src/auth/index.ts`, `src/app/auth.ts`, `auth.ts`, `auth.config.ts`
2. Un secret est présent dans l'env : `AUTH_SECRET` OU `NEXTAUTH_SECRET` OU `BETTER_AUTH_SECRET`, et non-placeholder

Le check tente aussi d'**inférer le mode** depuis l'env : présence de `ADMIN_PASSWORD_HASH_DEV` ou `_PROD` → `admin-credentials`, sinon `user-credentials`.

Fields returned : `{ ok, reason, authFile?, secretVar?, mode?: "admin-credentials"|"user-credentials" }`.

### `vercel` - projet linké à Vercel

`ok: true` si `.vercel/project.json` existe à la racine et contient `projectId` + `orgId` valides.

Fields returned : `{ ok, reason, projectId?, orgId? }`.

### `github-repo` - projet poussé sur un remote GitHub

`ok: true` si `.git/config` contient un remote pointant sur `github.com` (HTTPS ou SSH). Parse le owner et le nom du repo.

Fields returned : `{ ok, reason, owner?, repo?, nameWithOwner? }`.

### `i18n` - next-intl installé

`ok: true` si `next-intl` est listé dans les dependencies de `package.json` (racine) ou `apps/web/package.json`. Tente aussi de localiser le dossier `messages/` pour les traductions.

Fields returned : `{ ok, reason, packageJson?, messagesDir?: string|null }`.

### `stripe` - Stripe configuré

`ok: true` si `STRIPE_SECRET_KEY` est présente, non-placeholder, et commence par `sk_`. Détecte automatiquement le mode (`test` ou `live`).

Fields returned : `{ ok, reason, mode?: "test"|"live"|"unknown" }`.

### `storage` - Cloudflare R2 configuré

`ok: true` si `R2_ACCOUNT_ID` (ou `CLOUDFLARE_ACCOUNT_ID`), `R2_ACCESS_KEY_ID`, et `R2_SECRET_ACCESS_KEY` sont tous présents et non-placeholders.

Détecte aussi la **juridiction R2** depuis le format de `R2_ENDPOINT` :
- `https://<acc>.eu.r2.cloudflarestorage.com` → `jurisdiction: "eu"` (RGPD strict ✅)
- `https://<acc>.r2.cloudflarestorage.com` → `jurisdiction: "default"` (juridiction globale, données potentiellement hors UE)
- absent → `jurisdiction: "unknown"`

Si la juridiction n'est pas EU, retourne aussi un champ `jurisdictionWarning` (string) avec une recommandation de migration. `ok` reste `true` pour ne pas casser les setups existants - c'est à la skill consommatrice de surfacer le warning si pertinent (ex: dans le menu Step 0 de `add-storage`).

Fields returned : `{ ok, reason, bucket?: string|null, publicUrl?: string|null, jurisdiction?: "eu"|"default"|"unknown", jurisdictionWarning?: string|null }`.

### `analytics` - Google Analytics (GA4) configuré

`ok: true` si `NEXT_PUBLIC_GA_ID` est présente, non-placeholder, et commence par `G-` (format GA4).

Fields returned : `{ ok, reason, gaId? }`.

### `cloudflare` - token API Cloudflare configuré ET valide

Vérifie qu'un token API Cloudflare est en place dans l'env **système** (pas dans `.env`, parce que c'est une config machine partagée entre projets) ET qu'il est effectivement valide en interrogeant `https://api.cloudflare.com/client/v4/user/tokens/verify`.

`ok: true` si et seulement si :
1. `CLOUDFLARE_API_TOKEN` OU `CF_API_TOKEN` est présente (hypervibe convention = les deux pointent vers le même token - `wrangler` lit `CLOUDFLARE_API_TOKEN`, les appels `curl` REST API peuvent utiliser n'importe quel des deux noms)
2. La valeur n'est pas un placeholder
3. L'API Cloudflare retourne `{ success: true, result: { status: "active" } }` pour ce token

Si le check échoue, le `reason` inclut une suggestion : `- lance /start pour configurer`. À utiliser avant toute opération Cloudflare (DNS via curl API, Workers via wrangler, Email Routing via curl, R2 via wrangler ou curl...).

Fields returned : `{ ok, reason, varName? }`.

## Typical usage

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" db email)
# Parse with node -e (jq is not installed on the target machine)
db_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).db.ok)")
email_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).email.ok)")
email_provider=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).email.provider || 'none')")
```

## Rules

- **Always** use this helper when a skill's next step depends on a dependency being real (never `grep DATABASE_URL .env` inline - T3 placeholders systematically cause false positives).
- If a check returns `ok: false`, relay the `reason` to the user in plain language (translate from technical to non-tech - ex: *"DATABASE_URL pointe sur localhost"* → *"ta base pointe sur ton ordinateur, il en faut une accessible depuis internet"*). Then offer to invoke the corresponding `add-*` skill via a natural-language prompt.
- Exit code is always 0 - the script never fails just because a check is negative. Only a truly malformed invocation (unknown flag) exits non-zero.

## Extending

To add a new check (e.g., `auth`, `vercel-linked`, `github-repo`), add a function in `scripts/check-deps.mjs` and wire it into the dispatch switch. Document the new check here in the "Supported checks" section. Keep heuristics encapsulated - never require callers to reimplement them.
