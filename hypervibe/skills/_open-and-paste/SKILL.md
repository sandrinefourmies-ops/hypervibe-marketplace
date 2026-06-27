<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _open-and-paste
description: Internal pattern helper for skills that need the user to open a URL in their browser, perform a manual action (regenerate a key, create an OAuth client, copy a webhook secret, etc.), and paste the resulting value back. Standardizes the UX across all skills that require this flow - consistent messaging, browser auto-open, optional format validation, retry on invalid input. Triggered by any add-* skill or rotate-secret when a value must be obtained from an external provider's dashboard. Not meant to be invoked directly by users.
user-invocable: false
allowed-tools: Bash
---

# _open-and-paste - Pattern d'interaction navigateur + paste

Helper interne pour standardiser le flow *"l'user va dans son navigateur, fait une action manuelle chez un provider, paste la valeur ici"*. À invoquer depuis toute skill qui doit demander à l'user d'aller chercher une valeur chez un provider tiers.

Pas de "binaire" à appeler - c'est un **pattern de communication standardisé** que la skill caller suit, plus un petit script utilitaire pour ouvrir le navigateur.

---

## Quand l'utiliser

Toute skill qui doit obtenir une valeur depuis l'interface web d'un provider externe (CF tokens, API keys Stripe/Brevo/Resend/Anthropic/OpenAI, Google/GitHub OAuth credentials, etc.) où l'API publique du provider ne permet pas la création/lecture programmatique.

## Quand NE PAS l'utiliser

- Si la valeur peut être générée localement (utiliser `_generate-secret`)
- Si la valeur est déjà dans `.env` (pas besoin de re-paste)
- Si l'API du provider permet la création programmatique (faire un curl direct)

---

## Pattern complet - 5 étapes

### Étape 1 - Annoncer l'action à l'user

Afficher un message structuré, **toujours préfixé par 🌐** pour signaler visuellement qu'une action manuelle est requise.

Template :

> ## 🌐 Une action de ta part
>
> Je vais ouvrir **<NOM_DU_PROVIDER>** dans ton navigateur (URL : `<URL>`). Voici ce que tu vas faire :
>
> 1. <instruction 1 en langage simple>
> 2. <instruction 2>
> 3. <instruction 3>
> 4. Copie la valeur (qui ressemble à `<exemple format>`) et reviens ici la coller.
>
> <⚠️ warning si la valeur est one-shot - voir section dédiée plus bas>

### Étape 2 - Ouvrir le navigateur

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/open-url.mjs" "<URL>"
```

Le script gère cross-platform (macOS `open`, Windows `start`, Linux `xdg-open`). Si l'ouverture échoue silencieusement (très rare), pas grave - l'URL est de toute façon affichée en clair dans le message Étape 1, l'user peut copier-coller.

### Étape 3 - Attendre la valeur de l'user

L'user paste dans son prochain message. **Capture-la dans une variable mentale**, ne la relaye **jamais en clair** dans tes réponses suivantes.

### Étape 4 - Validation optionnelle de format

Si la skill caller a fourni un pattern attendu (regex), vérifier la valeur côté script ou inline :

- **Match** → continuer (Étape 5)
- **Pas match** → message clair :
  > La valeur que tu m'as donnée ne ressemble pas à ce que j'attendais (attendu : `<description du format en français>`, par exemple `sk_live_...`). Tu peux la re-vérifier et me la redonner ? Si tu es certain qu'elle est correcte, dis-moi *"force"* et je continue quand même.

Max **3 tentatives** sur format invalide, puis abort propre.

### Étape 5 - Confirmer (sans révéler la valeur)

> ✅ Valeur reçue (longueur : 47 caractères, préfixe `sk_live_`). Je continue avec <action suivante>.

Le caller passe à la suite (push vers Vercel, écriture dans `.env`, etc.).

---

## ⚠️ Warning "valeur one-shot"

Beaucoup de providers n'affichent une valeur secrète **qu'une seule fois** à sa création :
- GitHub OAuth client_secret
- Resend API key
- Brevo API key
- Stripe webhook signing secret (signing secret only - Reveal puis re-Reveal possible mais regen casse les webhooks)

Pour ces cas, **ajouter ce warning à l'Étape 1** :

> ⚠️ **Important** : cette valeur ne sera **plus jamais affichée** par <provider> après que tu fermes la fenêtre. Copie-la tout de suite avant de revenir ici.

---

## Catalogue de providers usuels

(à enrichir au fil de l'eau ; pour V1, voici les plus courants)

### Stripe - Secret Key

- URL : `https://dashboard.stripe.com/apikeys`
- Pré-conditions : compte Stripe + l'app/sub-account déjà créés
- Instructions :
  1. Si tu n'as jamais révélé la **Secret key** : clique **Reveal** sur la ligne correspondante
  2. Si tu veux en générer une nouvelle (rotation) : clique **Roll key** + confirme
  3. Copie la valeur (commence par `sk_live_` en production ou `sk_test_` en mode test)
- Format attendu : commence par `sk_live_` ou `sk_test_`, longueur ~100 chars

### Stripe - Webhook Secret

- URL : `https://dashboard.stripe.com/webhooks`
- Instructions :
  1. Ouvre l'endpoint webhook de ton app
  2. Section **Signing secret** → clique **Reveal**
  3. Copie la valeur
- Format : commence par `whsec_`

### Resend - API Key

- URL : `https://resend.com/api-keys`
- Instructions :
  1. Clique **Create API Key** en haut à droite
  2. Donne-lui un nom descriptif (ex: `<projet>-prod`)
  3. Copie la valeur **immédiatement** (one-shot)
- Format : commence par `re_`
- ⚠️ One-shot

### Brevo - API Key

- URL : `https://app.brevo.com/security/api-keys`
- Instructions :
  1. Clique **Generate a new API key**
  2. Donne-lui un nom
  3. Copie la valeur **immédiatement** (one-shot)
- Format : commence par `xkeysib-`
- ⚠️ One-shot

### Google OAuth - Client ID + Secret

- URL : `https://console.cloud.google.com/apis/credentials`
- Pré-conditions : projet Google Cloud existant
- Instructions :
  1. **Create Credentials → OAuth client ID**
  2. Type : **Web application**
  3. Authorized redirect URI : `<app-url>/api/auth/callback/google`
  4. Copie le **Client ID** (format `<digits>-<hash>.apps.googleusercontent.com`)
  5. Copie le **Client Secret** (format commence par `GOCSPX-`)
- 2 valeurs à demander : `AUTH_GOOGLE_ID` + `AUTH_GOOGLE_SECRET`

### GitHub OAuth - Client ID + Secret

- URL : `https://github.com/settings/developers`
- Instructions :
  1. **OAuth Apps → New OAuth App**
  2. Authorization callback URL : `<app-url>/api/auth/callback/github`
  3. Copie le **Client ID** (affiché direct, format `Ov...` ou `Iv...`)
  4. Clique **Generate a new client secret**
  5. Copie le **Client secret** **immédiatement** (one-shot)
- ⚠️ Le client secret est one-shot

### Anthropic - API Key (workspace-scoped)

- URL : `https://console.anthropic.com/settings/keys?workspace=<workspace-id>`
- Pré-conditions : workspace créé via Admin API au préalable
- Instructions :
  1. **Create Key**
  2. Donne-lui un nom (ex: `<projet>-prod`)
  3. Copie la valeur **immédiatement** (one-shot)
- Format : commence par `sk-ant-api`
- ⚠️ One-shot

### Anthropic - Admin Key

- URL : `https://console.anthropic.com/settings/admin-keys`
- Instructions : **Create Admin Key**, copie immédiatement
- Format : commence par `sk-ant-admin`
- ⚠️ One-shot

### Cloudflare - API Token (scoped, custom)

- URL : `https://dash.cloudflare.com/profile/api-tokens`
- Instructions :
  1. **Create Token → Custom token**
  2. Permissions à ajouter (selon usage) : Workers Scripts:Edit, R2:Edit, Workers KV Storage:Edit, etc.
  3. Account Resources : ton compte
  4. **Continue to summary → Create Token**
  5. Copie la valeur (format hex 40 chars)
- Format : 40 caractères alphanumériques

### Vercel - Personal Access Token

- URL : `https://vercel.com/account/tokens`
- Instructions :
  1. **Create Token**, donne-lui un nom
  2. Scope : Full Account (ou Team si applicable)
  3. Expiration : choisi (6 mois typique)
  4. **Create**
  5. Copie la valeur
- Format : varie

---

## Règles globales

- **Toujours afficher l'URL en clair** dans le message - l'user peut avoir un browser qui ne s'ouvre pas automatiquement
- **Toujours préfixer par 🌐** pour signaler une action manuelle requise
- **Toujours warn si valeur one-shot** (cf. liste plus haut)
- **Retry max 3 fois** sur format invalide
- **Jamais relayer la valeur en clair** dans une réponse Claude (sauf si l'user le demande explicitement pour debug)
- **Si plusieurs valeurs à paste dans la foulée** (ex: OAuth ID + Secret), les demander une par une, pas en batch - plus clair pour l'user et moins de risque d'erreur de paste
