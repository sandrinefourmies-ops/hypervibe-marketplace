<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-google-auth
description: "Add Google OAuth login to an existing project. Guides through Google Cloud Console setup and configures env vars automatically. Can be used standalone or called by /add-auth."
argument-hint: ""
---

# Add Google Auth - Configuration OAuth Google

Ajoute l'authentification Google OAuth à un projet existant. Peut être utilisée :
- **Standalone** (`/add-google-auth`) - sur un projet qui a déjà NextAuth configuré (via `/add-auth` ou `/bootstrap`)
- **Depuis `/add-auth`** - quand l'utilisateur choisit Google comme provider

Cette skill accompagne l'utilisateur pas-à-pas dans la Google Cloud Console, puis Claude Code prend le relais pour configurer les variables d'environnement partout.

---

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---


## Pré-requis

Avant de commencer, identifier :
- L'URL locale du projet : `http://localhost:3000`
- L'URL de production (depuis Vercel ou CLAUDE.md, typiquement `NEXT_PUBLIC_APP_URL`)
- L'URL de callback NextAuth : `<base_url>/api/auth/callback/google`

### Recommandation : configurer le domaine final AVANT

**Idéalement, lancer `/add-google-auth` APRÈS avoir configuré le domaine final via `/add-domain`.** Sinon les URLs OAuth pointeront vers `https://<projet>.vercel.app`, et il faudra revenir dans la Google Cloud Console **ajouter** (pas remplacer) les nouvelles URLs du domaine custom plus tard.

Vérifier `NEXT_PUBLIC_APP_URL` :
- **Si elle pointe vers un `.vercel.app`** → prévenir l'utilisateur et lui proposer : (a) faire `/add-domain` d'abord (recommandé), ou (b) continuer avec l'URL Vercel + venir ajouter les URLs custom plus tard.
- **Si elle pointe vers un domaine custom** → continuer.

---

## Étape 0 - Préflight : NextAuth est-il installé ?

Cette skill exige que NextAuth soit déjà en place (via `/add-auth` ou `/bootstrap`). On vérifie avant de lancer l'user dans la Google Cloud Console pour rien.

Invoke `_check-deps auth` :

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" auth)
auth_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).auth.ok)")
auth_mode=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).auth.mode || 'unknown')")
```

**Si `auth_ok = false`** - abort avec message simple :

> ⚠️ L'authentification de base n'est pas encore en place dans ce projet. Lance d'abord `/add-auth` pour mettre en place la connexion email/mot de passe, puis reviens sur `/add-google-auth` pour ajouter la connexion Google en complément.

**Si `auth_mode = "admin-credentials"`** - abort. L'OAuth Google ne s'applique pas au mode admin :

> Ton projet est configuré en mode **admin uniquement** - seul toi te connectes via un mot de passe fixe. La connexion Google sert pour un système où **tes utilisateurs** créent des comptes. Ce n'est donc pas compatible avec ton setup actuel.
>
> Si tu veux plutôt passer à un système à comptes utilisateurs (avec Google en bonus), il faut reprendre depuis `/add-auth` en choisissant cette fois "système pour tes utilisateurs".

**Sinon** (`auth_mode = "user-credentials"`) → continuer à l'Étape 1.

---

## Étape 1 - Créer ou sélectionner un projet Google Cloud

Afficher ce message à l'utilisateur :

> ### Configuration Google OAuth
>
> On va configurer l'authentification Google ensemble. Je te guide dans la console Google, et je m'occupe de tout configurer côté code et Vercel ensuite.
>
> **1. Ouvre la Google Cloud Console :**
> Rends-toi sur [console.cloud.google.com](https://console.cloud.google.com)
>
> **2. Crée un nouveau projet** (ou sélectionne un projet existant) :
> - En haut de la page, clique sur le **sélecteur de projets** (à droite du logo "Google Cloud")
> - Clique sur **"Nouveau projet"**
> - **Nom du projet** : entre le nom de ton app (ex : `mon-app`)
> - **Organisation** : laisse par défaut ou choisis la tienne
> - Clique sur **"Créer"**
> - Attends quelques secondes, puis sélectionne le projet nouvellement créé dans le sélecteur
>
> Dis-moi quand c'est fait.

Attendre la confirmation de l'utilisateur avant de continuer.

---

## Étape 2 - Configurer Google Auth Platform

⚠️ **Note importante sur l'UI Google Cloud** : depuis 2026, Google a remplacé l'ancien "Écran de consentement OAuth" par **"Google Auth Platform"** qui regroupe la config OAuth + les clients dans une interface unifiée. Le flow ci-dessous reflète la nouvelle UI. Si tu vois encore l'ancienne UI (rare), repère les libellés équivalents.

### 2.a - Lancer l'assistant "Premiers pas"

Afficher ce message :

> **3. Dans le menu de gauche**, va dans **"API et services"** > **"Écran de consentement OAuth"** (l'URL reste celle-là, mais ça t'amène maintenant sur **Google Auth Platform**).
>
> (Si tu ne vois pas le menu, clique sur le **menu hamburger ☰** en haut à gauche.)
>
> **4.** Tu arrives sur un écran "Google Auth Platform pas encore configuré". Clique sur le bouton bleu **"Premiers pas"** au centre.
>
> **5.** Un assistant en plusieurs étapes s'ouvre. Remplis-le comme suit :
>
> - **Informations sur l'application** :
>   - **Nom de l'application** : le nom affiché aux utilisateurs lors de la connexion (ex : `<NOM_DE_L_APP>`)
>   - **Adresse e-mail d'assistance utilisateur** : ton email
>   - Clique **"Suivant"**
>
> - **Cible** *(c'est le nom utilisé DANS L'ASSISTANT pour ce qu'on appelait avant "Type d'utilisateur" - note que dans la sidebar de gauche, la même notion s'appelle "Audience")* :
>   - Sélectionne **"Externe"** (permet à n'importe quel compte Google de se connecter)
>   - Clique **"Suivant"**
>
> - **Coordonnées** *(juste "Coordonnées", pas "Coordonnées du développeur")* :
>   - **Adresses e-mail** : ton email
>   - Clique **"Suivant"**
>
> - **Conditions d'utilisation** : coche la seule case présente (acceptation des règles Google API) et clique **"Continuer"**.
>
> **6.** Sur l'écran de confirmation final, clique sur **"Créer"** pour valider la configuration de Google Auth Platform.
>
> Dis-moi quand c'est fait.

Attendre la confirmation de l'utilisateur avant de continuer.

### 2.b - Ajouter les scopes (section "Accès aux données")

Une fois Google Auth Platform configuré, on ajoute les scopes nécessaires séparément :

> **7. Dans la sidebar gauche**, clique sur **"Accès aux données"**.
>
> **8.** Clique sur **"Ajouter ou supprimer des niveaux d'accès"**.
>
> **9.** Dans le panneau de droite qui s'ouvre, coche les **deux scopes minimaux** pour identifier un utilisateur :
> - `.../auth/userinfo.email`
> - `.../auth/userinfo.profile`
>
> (Ne coche **rien d'autre** - le minimum suffit, et plus tu demandes de scopes plus Google te demandera des justifications quand tu passeras en production.)
>
> **10.** Clique sur **"Mettre à jour"**.
>
> Dis-moi quand c'est fait.

Attendre la confirmation de l'utilisateur avant de continuer.

### 2.c - Ajouter des utilisateurs de test (section "Audience")

Tant que l'app est en mode test, seuls les utilisateurs explicitement listés peuvent se connecter via Google. On les ajoute maintenant :

> **11. Dans la sidebar gauche**, clique sur **"Audience"** *(ici c'est bien "Audience", pas "Cible" - Google utilise les deux mots selon le contexte : "Cible" dans l'assistant initial, "Audience" dans la sidebar)*.
>
> **12.** Tu vois une section **"Utilisateurs test"** *(note : c'est bien "Utilisateurs test", pas "Utilisateurs de test")*. Clique sur **"+ Add users"** (ou "+ Ajouter des utilisateurs").
>
> **13.** Ajoute ton adresse Gmail (et celles des autres personnes que tu veux autoriser à tester). Tu peux en ajouter jusqu'à 100. Valide.
>
> Dis-moi quand c'est fait.

Attendre la confirmation de l'utilisateur avant de continuer.

---

## Étape 3 - Créer les identifiants OAuth (section "Clients")

⚠️ Dans la nouvelle UI Google Auth Platform, ce qui s'appelait "API et services > Identifiants" est maintenant **"Clients"** dans la sidebar gauche de Google Auth Platform. C'est le même mécanisme, juste un nouveau chemin.

Construire la liste des URIs avant d'afficher le message :

- Origines JS : `http://localhost:3000` + `https://<production_url>` (et optionnellement l'URL Vercel d'origine `https://<projet>.vercel.app` comme fallback de test si un domaine custom est branché)
- URIs de redirection : `<origine>/api/auth/callback/google` pour chacune des origines ci-dessus

Afficher ce message :

> ### Créer les identifiants OAuth
>
> **14. Dans la sidebar gauche** de Google Auth Platform, clique sur **"Clients"**.
>
> **15.** Clique sur **"+ Créer un client"** (ou "+ Create client" selon la langue de ton interface).
>
> **16. Configure le client OAuth** :
> - **Type d'application** : sélectionne **"Application Web"**
> - **Nom** : `<NOM_DE_L_APP>` (c'est un nom interne pour t'y retrouver côté Google, pas vu par les utilisateurs)
>
> **17. Origines JavaScript autorisées** - clique **"+ Ajouter un URI"** pour chacune :
> - `http://localhost:3000`
> - `https://<production_url>`
> - *(Optionnel)* `https://<projet>.vercel.app` - utile comme fallback de test si tu as déjà branché un domaine custom et que tu veux garder l'URL Vercel d'origine accessible
>
> **18. URI de redirection autorisés** - clique **"+ Ajouter un URI"** pour chacune :
> - `http://localhost:3000/api/auth/callback/google`
> - `https://<production_url>/api/auth/callback/google`
> - *(Optionnel)* `https://<projet>.vercel.app/api/auth/callback/google`
>
> ⚠️ **Attention au chemin exact** : c'est `/api/auth/callback/google` (avec `api`, `auth`, `callback`, `google` dans cet ordre). Pas `/auth/callback/google` ni `/api/auth/google` ni `/callback/google` - NextAuth impose ce format précis.
>
> ℹ️ **Si `<production_url>` est encore une URL Vercel** (ex : `mon-app.vercel.app`, pas encore de domaine custom) : c'est OK pour démarrer. **Quand tu connecteras un vrai nom de domaine plus tard** (via `/add-domain`), il faudra revenir sur cet écran et **AJOUTER** (sans supprimer les anciennes URLs - ça permet de garder Vercel comme fallback) :
> - Origine JS : `https://ton-domaine.fr`
> - URI de redirection : `https://ton-domaine.fr/api/auth/callback/google`
>
> **19. Clique sur "Créer"**
>
> **20. Copie les identifiants** :
> Un popup apparaît avec :
> - **ID client** (format `123456789-xxxxxx.apps.googleusercontent.com`)
> - **Code secret du client** (chaîne aléatoire qui commence souvent par `GOCSPX-`)
>
> **Envoie-moi ces deux valeurs** et je m'occupe de tout configurer côté code + Vercel.

Remplacer `<production_url>`, `<projet>` et `<NOM_DE_L_APP>` par les valeurs réelles du projet courant avant d'afficher.

Attendre que l'utilisateur fournisse le Client ID et le Client Secret.

---

## Étape 4 - Claude Code configure tout

Une fois les deux valeurs reçues :

### 4a. Pousser les env vars

Invoquer `_push-env-vars` avec :
- `AUTH_GOOGLE_ID=<client_id_fourni>`
- `AUTH_GOOGLE_SECRET=<client_secret_fourni>`

Le helper écrit dans `.env` local ET pousse sur Vercel (production/preview/development) de façon idempotente (supprime les anciennes valeurs avant d'ajouter).

### 4b. Configurer le provider dans NextAuth

Dans `src/server/auth.ts`, s'assurer que le provider Google est configuré :

```typescript
import GoogleProvider from "next-auth/providers/google";

// Dans la config providers:
GoogleProvider({
  clientId: process.env.AUTH_GOOGLE_ID!,
  clientSecret: process.env.AUTH_GOOGLE_SECRET!,
}),
```

### 4c. Ajouter le bouton "Continuer avec Google" sur les pages signin/signup

Invoke `_detect-project-root` pour obtenir `WEB_DIR`, puis lance le helper qui patche les pages d'auth :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/setup-oauth-button.mjs" \
  --web-dir "$WEB_DIR" \
  --provider google
```

Le script :
- Détecte `src/app/signin/page.tsx` et `src/app/signup/page.tsx` (ou leurs équivalents sous `[locale]/` si i18n est actif), et insère un bouton "Continuer avec Google" + un séparateur "ou" sous le bouton de soumission email/password
- Est idempotent : si `signIn("google"` est déjà présent dans la page, ne touche à rien ; si un bloc OAuth existe déjà (un autre provider a été ajouté avant), empile le nouveau bouton dedans sans dupliquer le séparateur
- Détecte automatiquement si la page utilise `useTranslations` (variante i18n) ou des strings FR en dur (variante plain), et écrit le snippet approprié
- Si i18n est actif, ajoute les clés `signin.orSeparator`, `signin.continueWithGoogle`, `signup.orSeparator`, `signup.continueWithGoogle` aux fichiers `messages/<locale>.json` (FR/EN traduits, autres locales avec valeurs EN à raffiner manuellement)

Sans cette étape, le provider Google serait techniquement configuré côté serveur mais aucun bouton ne serait visible - l'utilisateur devrait passer par `/api/auth/signin` (page fallback de NextAuth) pour s'en servir.

### 4d. Mettre à jour CLAUDE.md

Invoquer `_update-claude-md` avec :
- `conventions`:
  - `- **OAuth Google** : callback URL = \`https://<production_url>/api/auth/callback/google\``
  - `- Google Cloud Console project : \`<nom_du_projet_google>\`` (demander à l'utilisateur si non connu)
  - `- **Quand on change le NEXT_PUBLIC_APP_URL** (ex : passage d'une URL Vercel à un domaine custom via \`/add-domain\`) : il faut OBLIGATOIREMENT aller dans Google Cloud Console > API et services > Identifiants > <nom_du_client_OAuth> et **AJOUTER** la nouvelle origine JavaScript + la nouvelle URI de redirection (\`https://<nouveau_domaine>/api/auth/callback/google\`). Ne pas supprimer les anciennes URLs (l'URL Vercel reste utile comme fallback de test). Sinon, le login Google plante en prod avec l'erreur \`redirect_uri_mismatch\`.`

---

## Étape 5 - Publication de l'app Google (optionnel)

Afficher ce message :

> ### Mode de publication
>
> Ton app Google est actuellement en **mode test**. Ça signifie que :
> - Seuls les utilisateurs ajoutés dans la section **"Audience > Utilisateurs test"** (Étape 2.c) peuvent se connecter
> - Le consentement affiche un avertissement "Google n'a pas validé cette application"
> - Maximum 100 utilisateurs de test
>
> **C'est parfait pour le développement et les premiers tests.**
>
> Quand tu seras prêt à ouvrir l'accès à tout le monde :
> 1. Va dans **Google Auth Platform > Audience** (dans la sidebar gauche)
> 2. Clique sur **"Publier l'application"**
> 3. Si tu n'utilises que les scopes `email` et `profile`, **pas besoin de vérification Google** - le passage en production est immédiat
> 4. Si tu utilises des scopes sensibles, Google demandera une vérification (peut prendre quelques jours/semaines)

---

## RGPD - Politique de confidentialité

Ajoute Google au registre des sous-traitants RGPD du projet :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/update-privacy-policy.mjs" --add google-oauth
```

Le helper est idempotent. Si la page `politique-de-confidentialite/page.tsx` existe, elle se met à jour automatiquement. Sinon, seul le registre est créé - `/rgpd-audit` pourra générer la page plus tard.

---

## Étape 6 - Vérification

Confirmer à l'utilisateur que tout est configuré :

- `.env` mis à jour avec `AUTH_GOOGLE_ID` et `AUTH_GOOGLE_SECRET`
- Variables poussées sur Vercel (production + preview + development)
- Provider Google configuré dans `src/server/auth.ts`
- CLAUDE.md mis à jour

Rappeler que :
- En local, tester avec `pnpm dev` puis aller sur `/signin` - le bouton "Continuer avec Google" doit apparaître sous le formulaire email/password
- L'app Google est en mode test - seuls les utilisateurs de test peuvent se connecter pour l'instant
- Pour passer en production, suivre les instructions de l'étape 5
