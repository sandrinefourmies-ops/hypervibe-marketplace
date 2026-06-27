<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _setup-render
description: Internal helper that ensures the Render API key lives in the Bitwarden vault (item RENDER, field api_key). Triggered by /add-automation and /add-agent before any Render REST API call. No CLI install - Render is driven 100% via its REST API (api.render.com/v1). Not meant to be invoked directly by users.
user-invocable: false
allowed-tools: Bash
---

# Setup Render (clé API au coffre) - Helper interne

Render est piloté **100% via son API REST** (`https://api.render.com/v1`) - **aucune CLI à installer**. Ce helper s'assure juste que la clé API Render est dans le coffre-fort, pour que n'importe quelle skill puisse appeler l'API. Tu parles en français à l'utilisateur.

L'API couvre tout ce dont le plugin a besoin : `GET /v1/owners` (workspaces), `GET /v1/services` (services), `GET /v1/logs` (logs). La création de service passe de toute façon par le Blueprint `render.yaml` + le dashboard (pas la CLI).

---

## Step 1 - S'assurer que le coffre est déverrouillé

Invoke skill: `_ensure-vault` (déverrouille le coffre Bitwarden, ou le met en place via `_add-keyring` s'il n'existe pas).

## Step 2 - La clé Render est-elle déjà au coffre ?

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get RENDER api_key >/dev/null 2>&1 && echo "key:present" || echo "key:missing"
```

- `key:present` → rien à faire, retourne à la skill appelante.
- `key:missing` → continue au Step 3.

## Step 3 - Demander à l'user de créer une clé API Render

Dis à l'user, en français :
> Pour piloter Render (workers, logs) je passe par son API REST. Il me faut une clé API que tu génères toi-même :
> 1. Va sur https://dashboard.render.com/u/settings → onglet **API Keys**
> 2. **Create API Key**, nomme-la (ex: `claude-code`)
> 3. Copie-la (tu ne pourras plus la revoir ensuite)
>
> Si tu n'as pas de compte Render, crée-en un (gratuit) sur https://render.com.
> ⚠️ Cette clé donne un accès complet à ton compte Render - elle va dans ton coffre-fort, jamais en clair dans une variable d'environnement.

Puis stocke-la dans le coffre (fenêtre à saisie masquée, la valeur ne transite jamais par Claude) :
```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name RENDER --service Render --fields api_key:secret
```

## Step 4 - Vérifier

```bash
K=$(node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get RENDER api_key)
curl -s -o /dev/null -w "%{http_code}\n" -H "Authorization: Bearer $K" "https://api.render.com/v1/owners?limit=1"
```

Attendu : `200`. Si `401`, la clé est mauvaise → redemande à l'user. Sinon, dis :
> ✅ Clé Render enregistrée dans le coffre. Render est piloté via son API REST - rien à installer.

Retourne le contrôle à la skill appelante (`/add-automation` ou `/add-agent`).
