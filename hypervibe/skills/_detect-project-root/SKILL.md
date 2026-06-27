<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _detect-project-root
description: Internal helper to detect the basic structure of the current project (project name, monorepo vs single app, web directory path, Next.js detection). Returns a minimal set of 4 variables that most add-* skills need at the very beginning of their execution. Idempotent and fast. Not meant to be invoked directly by users.
user-invocable: false
allowed-tools: Bash
---

# Detect Project Root - Internal helper

You detect the basic structure of the current project and return a minimal set of variables that the caller can reuse. Tu travailles silencieusement, sans déranger l'utilisateur sauf si le projet n'est pas détecté.

---

## What this helper returns

A 4-variable snapshot:

| Variable | Possible values | Used by |
|---|---|---|
| `PROJECT_NAME` | `my-app`, `hypervibe`, etc. | Tout : noms de buckets R2, workers, packages monorepo, `render.yaml`, etc. |
| `WEB_DIR` | `.` (single app) ou `apps/web` (monorepo) | add-db, add-cron, add-auth, _create-*-worker |
| `IS_MONOREPO` | `yes` / `no` | add-automation, add-db, _create-cloudflare-worker, _create-render-worker |
| `IS_NEXTJS` | `yes` / `no` | Toutes les skills add-* (pour refuser si le projet n'est pas Next.js) |

**This is intentionally minimal.** Specific checks like `HAS_DB`, `HAS_AUTH`, `HAS_RESEND` remain inline in the skills that need them - they are contextual and shouldn't pollute every skill's context.

---

## Step 1 - Detect monorepo vs single app

```bash
test -d apps/web && echo "monorepo" || echo "single"
```

Set `IS_MONOREPO` accordingly:
- `monorepo` → `IS_MONOREPO=yes`, `WEB_DIR=apps/web`
- `single` → `IS_MONOREPO=no`, `WEB_DIR=.`

## Step 2 - Read the project name

For **single app** (`WEB_DIR=.`):
```bash
node -e "process.stdout.write(require('./package.json').name)"
```

For **monorepo** (`WEB_DIR=apps/web`):
- Try the root `package.json` first (Bootstrap's convention is that the root package has the "real" project name):
  ```bash
  node -e "process.stdout.write(require('./package.json').name)"
  ```
- If the root name contains `-monorepo` suffix (e.g. `hypervibe-monorepo`), strip it to get the logical project name.
- Fallback: read `apps/web/package.json` if root is missing.

Set `PROJECT_NAME`.

## Step 3 - Verify Next.js

```bash
node -e "const p=require('./WEB_DIR/package.json'); process.stdout.write(p.dependencies?.next || p.devDependencies?.next || 'none')"
```

Replace `WEB_DIR` with the detected value. If the output is `none`, set `IS_NEXTJS=no`. Otherwise `IS_NEXTJS=yes`.

## Step 4 - Sanity check

If `PROJECT_NAME` is empty or `IS_NEXTJS=no`:

Tell the user, in French:
> Je n'arrive pas à détecter un projet Next.js dans le dossier actuel. Vérifie que :
> - Tu es bien à la racine du projet (ou dans `apps/web` / autre dossier T3)
> - Un `package.json` existe et contient `next` comme dépendance
>
> Si c'est un nouveau projet, lance d'abord `/bootstrap`.

Then return an error state to the caller (so it can abort).

## Step 5 - Return the snapshot

Report to the caller in this exact format so it can parse the values:

```
PROJECT_NAME=<value>
WEB_DIR=<value>
IS_MONOREPO=<yes|no>
IS_NEXTJS=<yes|no>
```

Example success output:
```
PROJECT_NAME=hypervibe
WEB_DIR=apps/web
IS_MONOREPO=yes
IS_NEXTJS=yes
```

The caller reads these 4 lines and uses them throughout its own execution without having to redetect anything.

---

## When to invoke this helper

Every `add-*` skill should call this in Step 1 (or wherever it currently does `test -f package.json`), **replacing** the ad-hoc detection code. The invocation is a single line:

> Invoke `_detect-project-root` to get PROJECT_NAME, WEB_DIR, IS_MONOREPO, IS_NEXTJS.

The helper is **idempotent** - calling it multiple times in the same session is fine (it just re-reads the filesystem).

## What this helper does NOT detect

These checks remain inline in the skills that need them, because they are contextual and used by only 1-2 skills each:

- `HAS_REAL_DB` - **check robuste obligatoire** (utilisé par `add-auth`, `add-backup-db`, et toute skill qui a besoin d'une vraie DB cloud) : (1) `DATABASE_URL` présent dans `.env`, ET (2) sa valeur ne pointe pas sur du local et n'est pas un placeholder - rejeter si la valeur matche `@localhost:` / `@127\.0\.0\.1:` / `placeholder` / `//postgres:postgres@` / `YOUR_DB` (les projets T3 bootstrapés ont un default type `postgresql://postgres:password@localhost:5432/test` qui passe la validation Zod mais n'est pas branché), ET (3) un `drizzle.config.ts`/`.js` existe (racine, `apps/web/`, ou `packages/db/`). Ne te contente JAMAIS de `grep DATABASE_URL .env` seul - faux positifs garantis.
- `HAS_AUTH` - check `src/server/auth.ts` → only used by `add-google-auth`, `add-github-auth`
- `HAS_RESEND` / `HAS_BREVO` - check API key presence → only used by `add-domain`
- `VERCEL_LINKED` - check `.vercel/project.json` → only used by `_setup-github-deploy`, `add-domain`, `_push-env-vars`

Do not try to add these to `_detect-project-root`. The helper stays minimal.
