<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _setup-2fa-admin
description: Internal. Sets up 2FA (TOTP) on a hypervibe admin-credentials login - mandatory for the single admin. TOTP code after the password, trusted-device cookie (24h), backup codes, idle auto-logout. The TOTP secret + backup codes are written to the Bitwarden vault (never the chat). Invoked by /add-2fa when the project is in admin mode. Not meant to be invoked directly by users.
argument-hint: ""
---

# Setup 2FA - Admin mode

Met en place la 2FA sur un login **admin** Hypervibe. Le cœur déterministe (install, génération du secret + codes, écriture du code, stockage coffre, push env) est dans `scripts/setup-2fa.mjs`. Cette skill gère le pré-flight (coffre), l'invocation, le montage de la déconnexion auto, et le résumé.

**Variables en entrée** (passées par `add-2fa`) : `PROJECT_NAME`, `WEB_DIR`, `AUTH_APP`.

## Public non-tech : zéro jargon, pas de commandes à taper, langage métier. Ne mentionne jamais les scripts `.mjs`.

---

## Step 1 - Pré-flight coffre-fort

Le secret 2FA + les codes sont stockés dans le coffre Bitwarden. Assure-toi qu'il est déverrouillé (pattern `_ensure-vault`) :

```bash
node "C:/Users/flavi/.claude/plugins/marketplaces/local-desktop-app-uploads/hypervibe/skills/_setup-2fa-admin/../../scripts/vault/vault.mjs" status
```

- `unlocked` → continue.
- `locked` / `expired` → préviens l'utilisateur ("coffre verrouillé, une fenêtre va s'ouvrir pour ton mot de passe maître"), puis :
  ```bash
  node "C:/Users/flavi/.claude/plugins/marketplaces/local-desktop-app-uploads/hypervibe/skills/_setup-2fa-admin/../../scripts/vault/launch.mjs" unlock
  ```
  (bloquant, l'utilisateur saisit son master pwd, auto-close au succès). Puis continue.
- Coffre pas installé → délègue à `_add-keyring`, puis continue.

> ℹ️ Si le coffre reste indisponible, le script bascule en repli (fichier gitignoré) - non bloquant.

---

## Step 2 - Lancer l'installation

```bash
node "C:/Users/flavi/.claude/plugins/marketplaces/local-desktop-app-uploads/hypervibe/skills/_setup-2fa-admin/../../scripts/setup-2fa.mjs" \
  --name "<PROJECT_NAME>" \
  --issuer "<PROJECT_NAME capitalisé>" \
  --web-dir "<WEB_DIR>"
```

7 sous-étapes (preflight, install otpauth + qrcode, secret TOTP, codes de secours, écriture du code, **stockage dans le coffre** + QR de scan, push des variables d'environnement). Termine par un handoff banner + JSON :
`{"success":true,"storedIn":"vault|file","vaultItem":"<NOM>_2FA","qrPath":"…/.2fa-setup/qrcode.png"}`

Relaie en langage simple (`↳ Génération de ton secret…`, `↳ Je range tes clés dans ton coffre-fort…`).

**Si succès** : capture `storedIn`, `vaultItem`, `qrPath`. Passe au Step 3.

**Si échec** : lis l'erreur au-dessus du banner (`❌ Failed at: <step>`, mappe 1:1 sur une fonction de `setup-2fa.mjs`). Causes : preflight (pas d'auth admin / 2FA déjà là), install (pnpm/réseau), push env. Si `src/lib/rate-limit.ts` manquait (projet ayant fait `/add-auth` hors bootstrap), le script en **crée un minimal automatiquement** pendant l'écriture du code : plus de build cassé.

---

## Step 3 - Monter la déconnexion auto (édition contextuelle)

Le script a créé `src/components/dashboard/idle-timeout.tsx` mais ne l'a pas monté. Dans `<WEB_DIR>/src/app/admin/(protected)/layout.tsx` :
1. `import { IdleTimeout } from "~/components/dashboard/idle-timeout";`
2. Rends `<IdleTimeout />` juste avant `{children}` (adapte au wrapper réel ; `<><IdleTimeout />{children}</>` si le layout retourne `<>{children}</>`).

Vérifie : `cd <WEB_DIR> && pnpm tsc --noEmit` puis `pnpm lint`.

---

## Step 4 - Update CLAUDE.md

Invoke `_update-claude-md` :
- `env-vars` : `- \`ADMIN_TOTP_SECRET\` — secret TOTP du 2FA admin` ; `- \`ADMIN_2FA_BACKUP_HASHES\` — codes de secours hachés (JSON)`
- `custom` heading `## Double authentification (2FA)`, body :
  ```
  Login admin = mot de passe + 2FA (code TOTP).
  - `loginAction` (`src/app/admin/signin/actions.ts`) = unique porte d'entrée (mot de passe + 2e facteur + cookie de confiance + preuve signée → signIn). NextAuth `authorize` valide la preuve (`verifyLoginProof`).
  - TOTP : `src/lib/auth-2fa.ts`, secret `ADMIN_TOTP_SECRET`. Codes : `src/lib/auth-backup-codes.ts`, hachés `ADMIN_2FA_BACKUP_HASHES`.
  - Appareil de confiance : cookie 24h. Déconnexion inactivité : `IdleTimeout` (30 min). Session 8h.
  - Secret + codes en clair : dans le coffre Bitwarden (item `<PROJET>_2FA`). Régénérer : supprimer `src/lib/auth-2fa.ts` puis relancer `/add-2fa`.
  ```

---

## Step 5 - Résumé final (tailored à l'appli)

> ## ✅ Double authentification activée
>
> Te connecter en admin demandera maintenant **ton mot de passe + un code à 6 chiffres** de **<AUTH_APP>**.
>
> **À faire maintenant (une fois) :**
> 1. Ouvre ton **coffre Bitwarden**, item **`<vaultItem>`** : ta clé TOTP et tes 8 codes de secours y sont (chiffrés, jamais affichés dans le chat).
> 2. Dans **<AUTH_APP>**, ajoute l'entrée : soit en **scannant** le QR (`<qrPath>`), soit en collant la **clé** depuis le coffre.
> 3. Garde les **codes de secours** à portée (ils sont déjà dans ton coffre) pour le cas où tu perdrais ton téléphone.
> 4. Une fois enrôlé, **supprime le dossier `.2fa-setup/`** (il ne contient que le QR de scan ; déjà ignoré par git). Dis-moi "supprime le dossier 2FA" et je le fais.
>
> Ensuite : mot de passe + code de <AUTH_APP>. Pendant 24h sur ce navigateur, seul le mot de passe sera redemandé ; déconnexion auto après 30 min d'inactivité.

**Si `storedIn = "file"`** (coffre indisponible au moment de l'install) : remplace le point 1 par *"ouvre `<dossier>/secrets.txt`, sauvegarde la clé + les codes dans ton gestionnaire de mots de passe, puis supprime le dossier `.2fa-setup/`"*.

⚠️ Ne réaffiche jamais le secret ni les codes dans le chat - ils sont dans le coffre (ou le fichier).
