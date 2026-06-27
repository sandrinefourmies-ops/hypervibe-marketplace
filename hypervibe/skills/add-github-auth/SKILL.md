<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-github-auth
description: "Add GitHub OAuth login to an existing project. Guides through GitHub OAuth App setup and configures env vars automatically. Can be used standalone or called by /add-auth."
argument-hint: ""
---

# Add GitHub Auth - Configuration OAuth GitHub

Ajoute l'authentification GitHub OAuth à un projet existant. Peut être utilisée :
- **Standalone** (`/add-github-auth`) - sur un projet qui a déjà NextAuth configuré (via `/add-auth` ou `/bootstrap`)
- **Depuis `/add-auth`** - quand l'utilisateur choisit GitHub comme provider

Cette skill accompagne l'utilisateur pas-à-pas dans les paramètres GitHub, puis Claude Code prend le relais pour configurer les variables d'environnement partout.

---

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---


## Pré-requis

Avant de commencer, identifier :
- L'URL locale du projet : `http://localhost:3000`
- L'URL de production (depuis Vercel ou CLAUDE.md)
- L'URL de callback NextAuth : `<base_url>/api/auth/callback/github`

---

## Étape 0 - Préflight : NextAuth est-il installé ?

Cette skill exige que NextAuth soit déjà en place (via `/add-auth` ou `/bootstrap`). On vérifie avant de lancer l'user dans la config GitHub pour rien.

Invoke `_check-deps auth` :

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" auth)
auth_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).auth.ok)")
auth_mode=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).auth.mode || 'unknown')")
```

**Si `auth_ok = false`** (pas d'`auth.ts` ou pas d'`AUTH_SECRET`) - abort avec message simple :

> ⚠️ L'authentification de base n'est pas encore en place dans ce projet. Lance d'abord `/add-auth` pour mettre en place la connexion email/mot de passe, puis reviens sur `/add-github-auth` pour ajouter la connexion GitHub en complément.

**Si `auth_mode = "admin-credentials"`** - abort. L'OAuth GitHub ne s'applique pas au mode admin (où tu es seul à te connecter avec un mot de passe figé). Message à l'user :

> Ton projet est configuré en mode **admin uniquement** - seul toi te connectes via un mot de passe fixe. La connexion GitHub sert pour un système où **tes utilisateurs** créent des comptes. Ce n'est donc pas compatible avec ton setup actuel.
>
> Si tu veux plutôt passer à un système à comptes utilisateurs (avec GitHub en bonus), il faut reprendre depuis `/add-auth` en choisissant cette fois "système pour tes utilisateurs".

**Sinon** (`auth_mode = "user-credentials"`) → continuer à l'Étape 1.

---

## Étape 1 - Créer une OAuth App sur GitHub

Afficher ce message à l'utilisateur :

> ### Configuration GitHub OAuth
>
> On va configurer l'authentification GitHub ensemble. Je te guide dans les paramètres GitHub, et je m'occupe de tout configurer côté code et Vercel ensuite.
>
> **1. Ouvre les paramètres développeur GitHub :**
> Rends-toi sur [github.com/settings/developers](https://github.com/settings/developers)
>
> (Tu peux aussi y aller via : GitHub → ton avatar en haut à droite → **Settings** → **Developer settings** tout en bas du menu de gauche)
>
> **2. Crée une nouvelle OAuth App** :
> - Clique sur **"OAuth Apps"** dans le menu de gauche
> - Clique sur **"New OAuth App"** (ou **"Register a new application"**)
>
> **3. Remplis le formulaire** :
> - **Application name** : le nom de ton app (ex : `Mon App`)
> - **Homepage URL** : `https://<production_url>`
> - **Application description** : optionnel, une courte description de ton app
> - **Authorization callback URL** : `http://localhost:3000/api/auth/callback/github`
>
> ⚠️ On met l'URL locale pour l'instant. On ajoutera l'URL de production après.
>
> **4. Clique sur "Register application"**
>
> Dis-moi quand c'est fait.

Remplacer `<production_url>` par l'URL réelle du projet avant d'afficher.

Attendre la confirmation de l'utilisateur avant de continuer.

---

## Étape 2 - Récupérer le Client ID et générer le Client Secret

Afficher ce message :

> ### Récupérer les identifiants
>
> Tu devrais maintenant être sur la page de ton OAuth App.
>
> **5. Client ID** :
> - Le **Client ID** est affiché directement sur la page (une chaîne de ~20 caractères)
>
> **6. Générer le Client Secret** :
> - Clique sur **"Generate a new client secret"**
> - GitHub affiche le secret une seule fois - **copie-le immédiatement**
> - ⚠️ Si tu quittes la page sans le copier, il faudra en regénérer un nouveau
>
> **Envoie-moi le Client ID et le Client Secret** et je m'occupe de tout configurer.

Attendre que l'utilisateur fournisse le Client ID et le Client Secret.

---

## Étape 3 - Claude Code configure tout

Une fois les deux valeurs reçues :

### 3a. Pousser les env vars

Invoquer `_push-env-vars` avec :
- `AUTH_GITHUB_ID=<client_id_fourni>`
- `AUTH_GITHUB_SECRET=<client_secret_fourni>`

Le helper écrit dans `.env` local ET pousse sur Vercel (production/preview/development) de façon idempotente.

### 3b. Configurer le provider dans NextAuth

Dans `src/server/auth.ts`, s'assurer que le provider GitHub est configuré :

```typescript
import GitHubProvider from "next-auth/providers/github";

// Dans la config providers:
GitHubProvider({
  clientId: process.env.AUTH_GITHUB_ID!,
  clientSecret: process.env.AUTH_GITHUB_SECRET!,
}),
```

### 3c. Ajouter le bouton "Continuer avec GitHub" sur les pages signin/signup

Invoke `_detect-project-root` pour obtenir `WEB_DIR`, puis lance le helper qui patche les pages d'auth :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/setup-oauth-button.mjs" \
  --web-dir "$WEB_DIR" \
  --provider github
```

Le script :
- Détecte `src/app/signin/page.tsx` et `src/app/signup/page.tsx` (ou leurs équivalents sous `[locale]/` si i18n est actif), et insère un bouton "Continuer avec GitHub" + un séparateur "ou" sous le bouton de soumission email/password
- Est idempotent : si `signIn("github"` est déjà présent dans la page, ne touche à rien ; si un bloc OAuth existe déjà (Google déjà ajouté avant), empile GitHub dedans sans dupliquer le séparateur
- Détecte automatiquement si la page utilise `useTranslations` (variante i18n) ou des strings FR en dur (variante plain), et écrit le snippet approprié
- Si i18n est actif, ajoute les clés `signin.orSeparator`, `signin.continueWithGithub`, `signup.orSeparator`, `signup.continueWithGithub` aux fichiers `messages/<locale>.json`

Sans cette étape, le provider GitHub serait techniquement configuré côté serveur mais aucun bouton ne serait visible - l'utilisateur devrait passer par `/api/auth/signin` (page fallback de NextAuth) pour s'en servir.

### 3d. Mettre à jour CLAUDE.md

Invoquer `_update-claude-md` avec :
- `conventions`: `- **OAuth GitHub** : callback URL = \`https://<production_url>/api/auth/callback/github\``

---

## Étape 4 - Ajouter l'URL de callback de production

Afficher ce message :

> ### Ajouter l'URL de production
>
> Dernière étape manuelle ! Il faut ajouter l'URL de callback de production dans ton OAuth App GitHub.
>
> **7. Retourne sur la page de ton OAuth App** :
> [github.com/settings/developers](https://github.com/settings/developers) → clique sur le nom de ton app
>
> **8. Modifie l'Authorization callback URL** :
> - Remplace l'URL actuelle (`http://localhost:3000/api/auth/callback/github`)
> - Par l'URL de production : `https://<production_url>/api/auth/callback/github`
>
> **9. Clique sur "Update application"**
>
> **💡 Astuce** : GitHub ne supporte qu'**une seule callback URL** par OAuth App. Pour que le dev local fonctionne aussi, deux options :
> - **Option A (recommandée)** : créer une **deuxième OAuth App** dédiée au dev local (callback = `http://localhost:3000/api/auth/callback/github`) et utiliser ses identifiants dans `.env` local
> - **Option B** : alterner l'URL dans les paramètres GitHub selon que tu testes en local ou en prod
>
> Dis-moi si tu veux que je t'aide à créer une deuxième OAuth App pour le dev local.

Remplacer `<production_url>` par l'URL réelle du projet avant d'afficher.

---

## RGPD - Politique de confidentialité

Ajoute GitHub au registre des sous-traitants RGPD du projet :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/update-privacy-policy.mjs" --add github-oauth
```

Le helper est idempotent. Si la page `politique-de-confidentialite/page.tsx` existe, elle se met à jour automatiquement. Sinon, seul le registre est créé - `/rgpd-audit` pourra générer la page plus tard.

---

## Étape 5 - Vérification

Confirmer à l'utilisateur que tout est configuré :

- `.env` mis à jour avec `AUTH_GITHUB_ID` et `AUTH_GITHUB_SECRET`
- Variables poussées sur Vercel (production + preview + development)
- Provider GitHub configuré dans `src/server/auth.ts`
- CLAUDE.md mis à jour

Rappeler que :
- En local, tester avec `pnpm dev` puis aller sur `/signin` - le bouton "Continuer avec GitHub" doit apparaître sous le formulaire email/password
- GitHub OAuth n'a pas de mode test - tout utilisateur GitHub peut se connecter immédiatement
- Si l'utilisateur veut restreindre l'accès, il doit gérer ça côté application (whitelist, rôles, etc.)
