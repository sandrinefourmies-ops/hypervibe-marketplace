<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _create-render-worker
description: Internal helper invoked by /add-automation once the Render API key is in the vault (Render is driven via its REST API, no CLI) and the project is a monorepo. Creates the apps/worker/ directory with a long-running TypeScript process template, generates render.yaml at the monorepo root, commits and pushes, then guides the user through the manual Render dashboard step (Blueprint creation). Not meant to be invoked directly by users.
user-invocable: false
allowed-tools: Bash
---

# Create Render Worker - Internal helper

You scaffold a Render Background Worker inside `apps/worker/` and generate the `render.yaml` that lets Render auto-create the service. Tu parles en français à l'utilisateur.

The caller (`/add-automation`) has already:
- Ensured the Render API key is in the vault (`_setup-render`) - Render is driven via its REST API (`api.render.com/v1`), no CLI
- Converted the project to a monorepo (`_convert-to-turborepo`)

Render Background Workers are designed for **long-running processes**: queue consumers, polling loops, persistent connections, agents that watch a stream. They are NOT for scheduled tasks (use `/add-cron` for that - Render free tier has no cron support anyway).

---

## Step 1 - Scaffold the worker package

```bash
mkdir -p apps/worker/src
```

Create `apps/worker/package.json`:

```json
{
  "name": "@<project-name>/worker",
  "version": "0.0.1",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js"
  },
  "dependencies": {
    "tsx": "^4.0.0"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "typescript": "^5.0.0"
  }
}
```

Replace `<project-name>` with the actual project name read from the root `package.json`.

Create `apps/worker/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "esModuleInterop": true,
    "strict": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src/**/*"]
}
```

Create `apps/worker/src/index.ts` with a long-running template:

```typescript
/**
 * Long-running worker entry point.
 *
 * This process is designed to run continuously on Render Background Worker.
 * Replace the main loop below with your actual logic (queue consumer,
 * stream processor, polling loop, persistent agent, etc.).
 */

const SHUTDOWN_SIGNALS = ["SIGINT", "SIGTERM"] as const;
let shouldShutdown = false;

for (const signal of SHUTDOWN_SIGNALS) {
  process.on(signal, () => {
    console.log(`[worker] Received ${signal}, shutting down gracefully...`);
    shouldShutdown = true;
  });
}

async function main() {
  console.log("[worker] Started at", new Date().toISOString());

  while (!shouldShutdown) {
    try {
      // TODO: replace with your actual work
      // Examples:
      //   - Poll a queue (Redis, SQS, ...)
      //   - Listen to a stream (websocket, SSE, ...)
      //   - Process pending DB rows
      //   - Run an AI agent loop
      console.log("[worker] tick at", new Date().toISOString());

      // Sleep to avoid burning CPU. Adjust to your use case.
      await new Promise((resolve) => setTimeout(resolve, 30_000));
    } catch (error) {
      console.error("[worker] Error in main loop:", error);
      // Backoff before retrying so we don't spam if there's a persistent error
      await new Promise((resolve) => setTimeout(resolve, 60_000));
    }
  }

  console.log("[worker] Shutdown complete.");
  process.exit(0);
}

main().catch((error) => {
  console.error("[worker] Fatal error:", error);
  process.exit(1);
});
```

Install dependencies:
```bash
pnpm install
```

## Step 2 - Generate render.yaml at the monorepo root

Create `render.yaml` at the **root of the monorepo** (not inside apps/worker/):

```yaml
services:
  - type: worker
    name: <project-name>-worker
    runtime: node
    plan: free
    rootDir: apps/worker
    buildCommand: pnpm install && pnpm build
    startCommand: pnpm start
    envVars:
      - key: NODE_VERSION
        value: "20"
      # Add other env vars here. For secrets, leave the value blank
      # and set them manually in the Render dashboard after the service is created.
```

Replace `<project-name>` with the actual project name.

⚠️ **Important** : on volontairement `type: worker` et **PAS** `type: cron` - le free tier Render ne supporte pas les cron jobs. Si l'user a besoin de scheduling, le caller (`/add-automation`) lancera `/add-cron` séparément.

## Step 3 - Commit and push

```bash
git add render.yaml apps/worker/
git commit -m "feat: add Render Background Worker"
git push
```

## Step 4 - Guide the user through Blueprint creation

Render does not auto-detect new `render.yaml` files in existing repos - the user must explicitly create a Blueprint from the dashboard.

Tell the user, in French:
> ✅ Le worker est scaffolde et le `render.yaml` est commité.
>
> **Action manuelle requise** pour créer le service sur Render :
>
> 1. Va sur https://dashboard.render.com
> 2. Clique **New** (en haut à droite) → **Blueprint**
> 3. Sélectionne ce repo (`<project-name>`)
> 4. Render va lire `render.yaml` et te proposer de créer le service `<project-name>-worker`
> 5. Clique **Apply** pour valider
> 6. Le worker va se déployer automatiquement (compte ~2-3 minutes)
>
> Pendant que ça déploie, **si tu as des variables d'environnement secrètes** (clés API, etc.), va dans le service nouvellement créé → **Environment** → ajoute-les manuellement (Render ne lit pas le `.env` du repo).
>
> Dis-moi quand le déploiement est terminé.

**Wait for the user to confirm.** Don't move to Step 5 until they say it's done.

## Step 5 - Verify the deployment (Render REST API, no CLI)

Lis la clé Render du coffre, puis liste les services :
```bash
K=$(node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get RENDER api_key)
curl -s -H "Authorization: Bearer $K" "https://api.render.com/v1/services?limit=50"
```

La réponse est un tableau de `{ service: {...} }`. Trouve l'objet dont `service.name` == `<project-name>-worker` et lis `service.id` + son état de déploiement (champ `serviceDetails`/`suspended`, ou via le dernier deploy ci-dessous).

Vérifie le dernier déploiement de ce service :
```bash
curl -s -H "Authorization: Bearer $K" "https://api.render.com/v1/services/<service-id>/deploys?limit=1"
```
`deploy.status` = `live` → tout bon. Si `build_failed` / `update_failed` / `canceled`, récupère les logs pour debugger :
```bash
OWNER=$(curl -s -H "Authorization: Bearer $K" "https://api.render.com/v1/owners?limit=1")   # lis [0].owner.id
curl -s -H "Authorization: Bearer $K" "https://api.render.com/v1/logs?ownerId=<owner-id>&resource=<service-id>&limit=50"
```
La réponse `logs[]` a `{ timestamp, message, labels }`. Aide l'user à debugger à partir de là.

## Step 6 - Return to caller

Tell the user:
> ✅ Render Background Worker en ligne.
>
> **Service** : `<project-name>-worker`
> **Code** : `apps/worker/src/index.ts`
> **Dashboard** : https://dashboard.render.com
> **Logs** : via le dashboard Render, ou en API `GET https://api.render.com/v1/logs?ownerId=...&resource=<service-id>`
> **Dev local** : `pnpm --filter=worker dev` (utilise tsx watch)
>
> ⚠️ **Free tier** : le worker s'endort après **15 minutes d'inactivité**. Pour un worker qui doit vraiment tourner 24/7 sans interruption, passe en plan payant ($7/mois starter).

Return control to the calling skill (`/add-automation`).
