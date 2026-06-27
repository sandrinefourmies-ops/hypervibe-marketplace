<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _setup-stripe-cli
description: Internal helper to install and authenticate the Stripe CLI on the user's machine. Triggered automatically by /add-stripe (and any other skill that needs Stripe CLI access) when `stripe --version` fails or when the user is not logged in. Not meant to be invoked directly by users.
user-invocable: false
allowed-tools: Bash
---

# Setup Stripe CLI - Internal helper

You install and authenticate the Stripe CLI on the user's machine. Tu parles en français à l'utilisateur.

This is a one-time setup. Once done, the Stripe CLI is available globally for all future Bootstrap projects on this machine.

---

## Step 1 - Detect platform

Run `uname -s` to detect the platform:
- `MINGW*`, `MSYS*`, `CYGWIN*` → **Windows**
- `Darwin` → **macOS**
- `Linux` → **Linux**

## Step 2 - Install the CLI

### Windows

Check if Scoop is available:
```bash
scoop --version
```

**If Scoop is installed:**
```bash
scoop bucket add stripe https://github.com/stripe/scoop-stripe-cli.git
scoop install stripe
```

**If Scoop is not installed**, tell the user:
> Pour installer la CLI Stripe sur Windows, je vais d'abord installer Scoop (un gestionnaire de paquets léger). Si tu préfères installer Stripe manuellement, télécharge le binaire depuis https://github.com/stripe/stripe-cli/releases/latest et ajoute-le à ton PATH, puis dis-moi quand c'est fait.

If the user accepts Scoop installation, run in PowerShell (the user must launch it manually):
```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
irm get.scoop.sh | iex
```

Then re-run the scoop install commands above.

### macOS

```bash
brew install stripe/stripe-cli/stripe
```

If Homebrew is not installed, tell the user to install it from https://brew.sh first.

### Linux

```bash
# Add Stripe CLI's GPG key and repository
curl -s https://packages.stripe.dev/api/security/keypair/stripe-cli-gpg/public | gpg --dearmor | sudo tee /usr/share/keyrings/stripe.gpg
echo "deb [signed-by=/usr/share/keyrings/stripe.gpg] https://packages.stripe.dev/stripe-cli-debian-local stable main" | sudo tee -a /etc/apt/sources.list.d/stripe.list
sudo apt update
sudo apt install stripe
```

## Step 3 - Verify installation

```bash
stripe --version
```

Expected output: `stripe version X.Y.Z`. If not, the install failed - investigate before continuing.

## Step 4 - Authenticate

Tell the user:
> Je vais maintenant te connecter à ton compte Stripe. Une fenêtre va s'ouvrir dans ton navigateur - connecte-toi (ou crée un compte si tu n'en as pas encore) puis valide l'autorisation. Si tu n'as pas encore de compte Stripe, va sur https://dashboard.stripe.com/register.

Run:
```bash
stripe login
```

This opens a browser for OAuth. Wait for the user to confirm.

## Step 5 - Verify authentication

```bash
stripe config --list
```

Should show `test_mode_api_key` or `live_mode_api_key`. If not, the auth failed - re-run `stripe login`.

## Step 6 - Done

Tell the user:
> ✅ Stripe CLI installée et connectée. Tu n'auras pas à refaire cette étape pour tes futurs projets Bootstrap.

Return control to the calling skill (typically `/add-stripe`).
