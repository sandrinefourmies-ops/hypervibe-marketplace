<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _setup-github-deploy
description: Internal helper invoked by /add-collab. Sets up GitHub Actions to deploy a Vercel-linked project, replacing Vercel's native Git integration. Configures Vercel token, GitHub secrets, the deploy workflow file, updates CLAUDE.md, and tells the user to suspend Vercel's native integration. Not meant to be invoked directly by users.
user-invocable: false
allowed-tools: Bash
---

# Setup GitHub Deploy - Internal helper

You configure GitHub Actions to deploy a Vercel-linked project so that any GitHub collaborator can trigger deployments without a Vercel account. Tu parles en français à l'utilisateur.

This is a one-time setup per project. Once done, `/add-collab` will skip directly to collaborator management.

The caller (`/add-collab`) has already verified that the setup is missing - do not re-check, go straight to Step 1.

---

## Step 1 - Check prerequisites

```bash
gh auth status
vercel whoami
```

Verify the project is linked to Vercel:
```bash
test -f .vercel/project.json && echo "linked" || echo "not linked"
```

If `.vercel/project.json` does not exist, the project must be linked first. Tell the user:
> Le projet n'est pas encore lié à Vercel. Lance d'abord `vercel link` ou `/bootstrap` complet, puis relance `/add-collab`.

Then exit. Otherwise continue.

## Step 2 - Get a Vercel token

Vercel tokens **cannot** be created via CLI - the user must generate one manually.

Tell the user, in French:
> Pour que GitHub Actions puisse déployer à ta place sur Vercel, il a besoin d'un **token Vercel**.
>
> 1. Va sur https://vercel.com/account/tokens
> 2. Clique sur **Create Token**
> 3. Donne-lui un nom parlant (par exemple : `github-actions-{project-name}`)
> 4. Choisis l'expiration que tu veux (`No expiration` est OK pour un projet perso)
> 5. Clique **Create** et **copie le token immédiatement** (tu ne pourras plus le voir après)
> 6. Colle-le-moi ici
>
> ⚠️ Ce token aura les permissions de ton compte Vercel. Garde-le secret et ne le commit pas.

**Ne pas continuer avant que l'utilisateur ait fourni le token.**

## Step 3 - Read project info from `.vercel/project.json`

```bash
cat .vercel/project.json
```

Extract `orgId` and `projectId`. They sont nécessaires pour le workflow.

## Step 4 - Store the 3 secrets in GitHub

```bash
gh secret set VERCEL_ORG_ID --body "<orgId from .vercel/project.json>"
gh secret set VERCEL_PROJECT_ID --body "<projectId from .vercel/project.json>"
gh secret set VERCEL_TOKEN --body "<token provided by user>"
```

Verify all 3 are set:
```bash
gh secret list
```

You should see `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, and `VERCEL_TOKEN` listed. If one is missing, re-run the corresponding `gh secret set`.

## Step 5 - Create the workflow file

Create `.github/workflows/deploy.yml`:

```yaml
name: Vercel Deploy

# Why no `vercel pull → build → deploy --prebuilt` pattern:
# `vercel pull` does NOT download env vars marked "Sensitive" on Vercel
# (it's a security feature). If the user marks any required env var as
# Sensitive (highly recommended for secrets - ADMIN_PASSWORD_HASH, AUTH_SECRET,
# API keys), then `vercel build` on the GHA runner crashes because the env
# validator (T3 Zod schema) sees those vars as undefined.
#
# Solution: skip the `pull → build` part and let Vercel do the build itself.
# `vercel deploy [--prod]` without `--prebuilt` uploads the source code, and
# Vercel builds it inside its own infrastructure where Sensitive vars ARE
# injected (same behavior as the native GitHub auto-deploy integration).
#
# Trade-off: build minutes are consumed on Vercel (Hobby = 6000 min/mo, free)
# instead of GHA. Slightly slower (no GHA cache for node_modules) but ~10-30 s
# of difference on T3 projects, negligible. Build logs land in the Vercel
# dashboard, where the user is already going for analytics + env management.
#
# Result: the user can mark any var as Sensitive without breaking the GHA
# deploy - same security posture as Vercel's native integration, while still
# letting GitHub collaborators trigger deploys without paying for Vercel seats.

env:
  VERCEL_ORG_ID: ${{ secrets.VERCEL_ORG_ID }}
  VERCEL_PROJECT_ID: ${{ secrets.VERCEL_PROJECT_ID }}

on:
  push:
    branches:
      - main
      - '**'

jobs:
  deploy-preview:
    if: github.ref != 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Install Vercel CLI
        run: npm install -g vercel

      - name: Deploy preview
        id: deploy
        run: |
          url=$(vercel deploy --token=${{ secrets.VERCEL_TOKEN }} --yes)
          echo "url=$url" >> "$GITHUB_OUTPUT"

      - name: Comment deploy URL on commit
        uses: actions/github-script@v7
        with:
          script: |
            github.rest.repos.createCommitComment({
              owner: context.repo.owner,
              repo: context.repo.repo,
              commit_sha: context.sha,
              body: `Preview deployment: ${{ steps.deploy.outputs.url }}`
            });

  deploy-production:
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Install Vercel CLI
        run: npm install -g vercel

      - name: Deploy production
        run: vercel deploy --prod --token=${{ secrets.VERCEL_TOKEN }} --yes
```

> **Note:** if the production branch is not `main`, replace `main` with the correct branch name throughout.
>
> **Sensitive vars sécurité** : tu peux (et tu devrais) marquer tous tes secrets en "Sensitive" sur Vercel - `ADMIN_PASSWORD_HASH_*`, `AUTH_SECRET`, `STRIPE_SECRET_KEY`, etc. Ce workflow est conçu pour fonctionner avec sensitive activé, contrairement aux templates GHA habituels (qui utilisent `vercel pull → build → deploy --prebuilt` et cassent dès qu'une var est sensitive).

## Step 6 - Commit and push the workflow

```bash
git add .github/workflows/deploy.yml
git commit -m "ci: add GitHub Actions deploy for collaborators"
git push
```

Verify the workflow triggers on this push and the deployment succeeds. Wait a few seconds, then check:
```bash
gh run list --workflow=deploy.yml --limit 1
```

If the run is queued or in progress, that's fine - note it but continue. If the run failed immediately (most often a missing secret), investigate and fix before continuing.

## Step 7 - Update CLAUDE.md

Add (or update) a line in the **Stack** section of `CLAUDE.md`:
> Deploy mode: GitHub Actions (collaborator-friendly, no Vercel seats needed)

## Step 8 - Tell the user to suspend Vercel's native integration

This is **the only manual step** the user must do. Without it, every push will trigger TWO deployments (one from Vercel native, one from GitHub Actions), wasting build minutes and causing race conditions.

Tell the user, in French:
> ✅ Le déploiement via GitHub Actions est en place.
>
> **Action manuelle requise** : il faut maintenant **suspendre** l'intégration Vercel native sur GitHub, sinon tu auras deux déploiements en parallèle à chaque push.
>
> 1. Va sur **GitHub** → ton repo → **Settings** → **Integrations** (ou **Applications**)
> 2. Trouve **Vercel** dans la liste
> 3. Clique sur **Configure** puis **Suspend**
> 4. ⚠️ **Ne pas désinstaller** - juste suspendre. Comme ça tu pourras revert facilement si besoin.
>
> Dis-moi quand c'est fait.

**Wait for the user to confirm** before returning control to the caller.

## Step 9 - Done

Tell the user:
> ✅ Configuration GitHub Actions terminée. Tu peux maintenant gérer tes collaborateurs.

Return control to the calling skill (typically `/add-collab`).
