<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-2fa
description: Add two-factor authentication (2FA TOTP) to an existing T3 project's login. Orchestrator - asks which authenticator app the user wants, detects whether the project uses admin auth (single fixed login) or user accounts, and delegates to the right setup. Admin mode - 2FA is mandatory for the single admin, secret + backup codes stored in the Bitwarden vault. User mode - 2FA is optional per user, each user enables it from their account page, secrets + backup codes stored per-user in the database. Requires the project to already have hypervibe auth (`/add-auth`).
argument-hint: ""
---

# Add 2FA - Orchestrateur

Ajoute la **double authentification** (code TOTP d'une appli d'authentification) au login du projet. Cette skill est un **orchestrateur** : elle demande l'appli souhaitée, détecte le mode d'auth, et délègue à la bonne sous-skill (cachées, préfixées `_`) :
- **Mode admin** (login unique) → `_setup-2fa-admin` : 2FA obligatoire, secret + codes dans le **coffre Bitwarden**.
- **Mode utilisateurs** (comptes) → `_setup-2fa-users` : 2FA **optionnelle par utilisateur** (chacun l'active depuis son compte), secrets + codes **en base de données** par utilisateur.

## Communication de progression

Affiche une checklist en langage naturel, annonce avec `↳ …` puis `✅`. **Jamais** "Step N" interne, **jamais** les noms de sous-skills `_…` ni de scripts `.mjs` dans tes messages - parle métier.

## Public non-tech : zéro jargon gratuit, pas de commandes à taper, choix en langage naturel.

---

## Step 0 - Détecter le projet

Invoke `_detect-project-root` → `PROJECT_NAME`, `WEB_DIR`, `IS_NEXTJS`. Abort si `IS_NEXTJS=no`.

---

## Step 1 - Détecter le mode d'auth

Lis le marker :

```bash
[ -f "<WEB_DIR>/src/server/auth.ts" ] && grep -E "^// hypervibe:auth-modes" "<WEB_DIR>/src/server/auth.ts" | head -1
```

- **Pas de fichier / pas de marker** → **aucune auth installée**. La 2FA a besoin d'une auth ; propose-la (ne te contente pas d'arrêter). Explique :
  > La double authentification se pose **par-dessus** une authentification, et ton projet n'en a pas encore. Je peux en installer une maintenant, puis ajouter la 2FA juste après.

  **Use the askUser tool** :
  > Veux-tu que j'installe une authentification d'abord ?
  - "Oui - une interface admin (un seul login protégé, pour toi)"
  - "Oui - des comptes utilisateurs (tes visiteurs créent un compte)"
  - "Non, pas maintenant"

  Selon la réponse :
  - **admin** ou **utilisateurs** → read and execute `add-auth` (en lui indiquant le mode choisi). Quand c'est fait, **relis le marker** (`grep` ci-dessus), recalcule `MODE`, et continue au Step 2.
  - **non** → arrête-toi proprement (« OK, reviens quand tu veux : `/add-2fa` une fois l'auth en place »).
- **Marker = `admin`** → `MODE = admin`.
- **Marker contient `users`** (`users` ou `admin, users`) → `MODE = users`. (En `admin, users`, on traite le 2FA **utilisateurs** : c'est le flux qui concerne les comptes ; le login admin éventuel garde son mot de passe.)
- **Déjà installé** : si `<WEB_DIR>/src/lib/auth-2fa.ts` (admin) ou une table 2FA per-user existe déjà → dis-le et propose la régénération plutôt que de relancer.

---

## Step 2 - Demander l'appli d'authentification

**Use the askUser tool** (c'est la première chose qu'on demande) :

> Quelle appli d'authentification veux-tu utiliser pour les codes à 6 chiffres ?

Suggestions : "Google Authenticator", "Microsoft Authenticator", "Authy", "1Password (ou un autre gestionnaire)".

Capture dans `AUTH_APP`. Le TOTP est une norme ouverte → le même QR marche partout ; la réponse sert à personnaliser les instructions finales. Ne bloque pas si l'utilisateur en cite une autre.

---

## Step 3 - Déléguer à la bonne sous-skill

Passe `PROJECT_NAME`, `WEB_DIR`, `AUTH_APP` à la sous-skill :

- **`MODE = admin`** → read and execute `_setup-2fa-admin`.
- **`MODE = users`** → read and execute `_setup-2fa-users`.

La sous-skill gère tout (installation, sécurité des secrets, résumé). Quand elle rend la main, c'est terminé - l'orchestrateur n'a rien à ajouter.
