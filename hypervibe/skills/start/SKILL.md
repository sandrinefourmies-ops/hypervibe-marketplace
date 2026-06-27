<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: start
description: First-time onboarding for Hypervibe. Checks that all prerequisites are installed (CLIs, accounts, auth), explains what the plugin does, and guides toward the first /bootstrap. Use when someone installs the plugin for the first time.
---

# Start - Première utilisation

Tu accueilles un nouvel utilisateur de Hypervibe. Ton rôle est de vérifier que tout est en place, installer ce qui manque, et le guider vers son premier projet. Tu parles en français, simplement et avec enthousiasme.

---

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---


## Étape 1 - Bienvenue + Détection OS

Afficher le message de bienvenue, puis détecter silencieusement l'OS :

```bash
uname -s 2>/dev/null || echo "Windows"
```

- Résultat `Darwin` → **macOS** → stocker `OS=mac`
- Résultat contenant `MINGW`, `MSYS`, ou `Windows` → **Windows** → stocker `OS=windows`
- Résultat `Linux` → **Linux** → stocker `OS=linux`

> **Bienvenue dans Hypervibe !**
>
> Ce plugin te permet de créer des applications web complètes en quelques minutes. Tu décris ce que tu veux, je construis.
>
> Je vais d'abord vérifier ton environnement et installer ce qui manque.

**Toutes les étapes suivantes s'adaptent selon l'OS détecté.**

---

## Étape 2 - Audit silencieux

Exécuter **toutes** ces vérifications en parallèle, silencieusement :

```bash
node --version 2>/dev/null
pnpm --version 2>/dev/null
git --version 2>/dev/null
gh --version 2>/dev/null
gh auth status 2>/dev/null
vercel --version 2>/dev/null
vercel whoami 2>/dev/null
wrangler --version 2>/dev/null
wrangler whoami 2>/dev/null
```

> **Note** : plus de CLI Resend ni de connecteur MCP (Hostinger, GSC, Neon) à auditer - ces services passent désormais par leur API REST avec une clé rangée dans le **coffre-fort** (Bitwarden). Le coffre se met en place à l'Étape 3, et les clés transverses (Cloudflare, Neon, email) y sont collectées aux Étapes 4 et 7.

### Cloudflare token (rangé dans le coffre)

Cloudflare est utilisé par 4 addons (`/add-domain`, `/add-email`, `/add-cron`, `/add-storage`). Un seul API token, désormais **rangé dans le coffre-fort** (item `CLOUDFLARE`, champ `api_token`). `wrangler` le lit à la volée (helper `wrangler-env-init.mjs`).

Vérifier sa présence (uniquement si le coffre est déjà déverrouillé - sinon on le collecte à l'Étape 4) :
```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get CLOUDFLARE api_token >/dev/null 2>&1 && echo "présent" || echo "à configurer (Étape 4)"
```

### Neon
La clé API Neon est **rangée dans le coffre** (item `NEON`, champ `api_key`), collectée à l'Étape 7. Provisioning + SQL via API REST / helper `run-sql.mjs`.

Classification de chaque outil : ✅ installé+connecté · ⚠️ installé sans login · ❌ non installé.

---

## Étape 3 - Installation automatique des fondations

⚠️ **Installer Node.js, Git et pnpm automatiquement, sans demander, directement via bash. Ne PAS créer de script pour cette étape.**

Les CLIs (GitHub, Vercel, Wrangler) ne sont jamais installées ici - elles sont proposées à l'étape 4 après validation.

### Windows

**Vérifier winget** (nécessaire pour installer Node.js et Git) :
```bash
winget --version 2>/dev/null
```
Si winget n'est pas disponible, l'installer automatiquement via PowerShell :
```bash
powershell.exe -ExecutionPolicy Bypass -Command "Invoke-WebRequest -Uri 'https://github.com/microsoft/winget-cli/releases/latest/download/Microsoft.DesktopAppInstaller_8wekyb3d8bbwe.msixbundle' -OutFile \"$env:TEMP\\winget.msixbundle\"; Add-AppxPackage -Path \"$env:TEMP\\winget.msixbundle\""
```
Revérifier avec `winget --version`. Si ça échoue, informer l'utilisateur :
> L'installation automatique de winget a échoué. Installe-le manuellement : https://aka.ms/getwinget (App Installer dans le Microsoft Store). Relance `/start` ensuite.

**Ne pas continuer sans winget.**

**Node.js** (si absent) :
```bash
winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements 2>&1
```
Après l'install, forcer la mise à jour du PATH dans la session bash courante :
```bash
export PATH="/c/Program Files/nodejs:$PATH"
```

**Git** (si absent) :
```bash
winget install Git.Git --accept-package-agreements --accept-source-agreements 2>&1
```

**pnpm** (si absent) :
```bash
npm install -g pnpm
```

### macOS

**Homebrew** (si absent) :
```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```

⚠️ **Juste après l'install, `brew` n'est PAS sur le PATH du shell** (Apple Silicon l'installe dans `/opt/homebrew`, Intel dans `/usr/local`). **Avant toute commande `brew`**, le mettre sur le PATH - pour la session courante ET les futures (zsh = défaut macOS). Fais-le **dans le même bloc** que l'install (les variables shell ne persistent pas entre commandes) :

**Node.js + Git** (si absents) :
```bash
# résoudre brew par chemin absolu (PATH pas encore rafraîchi)
BREW=$([ -x /opt/homebrew/bin/brew ] && echo /opt/homebrew/bin/brew || echo /usr/local/bin/brew)
# persister pour les futurs shells
grep -q "brew shellenv" ~/.zprofile 2>/dev/null || echo 'eval "$('"$BREW"' shellenv)"' >> ~/.zprofile
# activer dans la session courante + installer
eval "$("$BREW" shellenv)" && brew install node git
```

**pnpm** (si absent) :
```bash
npm install -g pnpm
```

### Vérification post-install

```bash
node --version && npm --version && pnpm --version
```

Si une installation échoue, afficher l'erreur exacte et s'arrêter.

### Pnpm global bin dans le PATH (cross-platform, idempotent)

`pnpm` installe les CLIs globales (`pnpm add -g <cli>`) dans un dossier dédié (`%LOCALAPPDATA%\pnpm` sur Windows, `~/Library/pnpm` sur macOS, `~/.local/share/pnpm` sur Linux). Ce dossier doit être dans le PATH pour que `vercel`, `wrangler`, `neonctl`, etc. soient invocables sans chemin absolu. Or `npm install -g pnpm` (Step 3) installe la dernière version de pnpm disponible sans configurer le PATH - il faut un `pnpm setup` séparé. Sans ça, chaque skill qui fait `vercel --version` rencontre `command not found` et perd 5-10 lignes à le diagnostiquer (vu en prod 2026-05-02).

Lance ce script. Il wrap `pnpm setup`, qui est la commande canonique cross-platform pour configurer PNPM_HOME + PATH (User registry sur Windows, `~/.zshrc` ou `~/.bashrc` sur Unix). Idempotent - re-run est un no-op si déjà configuré.

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/ensure-pnpm-globalbin.mjs"
```

Sortie attendue :
- `OK` (cas normal) → ne rien dire à l'utilisateur, continuer silencieusement.
- `ERROR: <reason>` → mentionner brièvement à l'utilisateur dans le rapport final (ne pas bloquer ; les CLIs pnpm seront utilisables après un `pnpm setup` manuel).

⚠️ **Pour le terminal actuel** : `pnpm setup` modifie le PATH au niveau du shell rc / registry - pas du process en cours. Si une commande pnpm-installée doit être lancée TOUT DE SUITE (avant restart du terminal), Claude peut faire un `export PATH` au début du Bash :
- Windows : `export PATH="$PATH:/c/Users/$USER/AppData/Local/pnpm"`
- macOS : `export PATH="$PATH:$HOME/Library/pnpm"`
- Linux : `export PATH="$PATH:$HOME/.local/share/pnpm"`

### Gitleaks - protection anti-fuite de secrets, machine-wide (cross-platform, idempotent)

Gitleaks scanne le diff staged à chaque `git commit` et bloque le commit si un pattern de secret est détecté (clés API, tokens, connection strings, JWT…). On l'installe **une fois au niveau machine** : binaire dans le PATH user, hook git global, config commune. Tous les repos (passés, présents, futurs) en bénéficient automatiquement, sans rien committer dans les projets. Important quand on travaille avec des LLMs et qu'on copie-colle souvent des `.env`.

Lance ce script (cross-platform, idempotent - Windows / macOS / Linux) :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/setup-gitleaks-global.mjs"
```

Le script :
- Télécharge le binaire gitleaks officiel depuis GitHub releases (latest, ~10 Mo)
- L'installe dans `%LOCALAPPDATA%\gitleaks` (Windows) ou `~/.local/bin` (Mac/Linux)
- Ajoute au User PATH **sans jamais utiliser `setx PATH`** (PowerShell `[Environment]::SetEnvironmentVariable` sur Windows, ligne ajoutée dans `~/.zshrc` ou `~/.bashrc` sur Mac/Linux)
- Crée `~/.git-hooks/pre-commit` qui invoque gitleaks sur les fichiers stagés
- Crée `~/.gitleaks.toml` avec une allowlist Hypervibe-friendly (placeholders `.env.example`, lockfiles, fixtures…)
- Configure `git config --global core.hooksPath` avec le bon format selon l'OS

Sortie attendue (sur stdout, 1 ligne) :
- `OK` → déjà installé + configuré, ne rien dire à l'user, continuer
- `INSTALLED` → premier setup réussi, mentionner dans le rapport final (Étape 4) : "Protection anti-fuite de secrets activée sur toute la machine"
- `ERROR: <reason>` → mentionner à l'user, non-bloquant (les commits continueront sans cette protection)

⚠️ **Tracker le statut dans `STATUS_GITLEAKS`** (variable mentale) pour la passer en flag à l'Étape 9 (`--with-gitleaks` à `update-global-claude-md.mjs`).

---

## Étape 3bis - Coffre-fort de clés (Bitwarden) - OBLIGATOIRE

Le coffre-fort chiffré garde les clés transverses du participant (Cloudflare, Neon, email) hors du disque en clair. On le met en place AVANT de collecter ces clés (Étapes 4, 7 et 7bis).

**Installer l'outil `bw`** (idempotent) :
```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/install-bw.mjs"
```
- `OK` → déjà là. `INSTALLED…` → installé (exporter le PATH pour la session : `export PATH="$PATH:$HOME/.hypervibe/bin"`). `ERROR:` → signaler, non bloquant.

**Vérifier l'état du coffre** :
```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" status 2>/dev/null
bw status 2>/dev/null
```
- `unlocked` → coffre déjà prêt, passer à l'Étape 4.
- `bw status` = `unauthenticated` (pas de compte connecté) → **lancer immédiatement la skill `_add-keyring` par défaut, SANS demander de confirmation** : le coffre est OBLIGATOIRE, il n'y a rien à décider. Ne JAMAIS poser de question du type « veux-tu configurer ton coffre-fort maintenant ? », ne pas attendre de validation : enchaîner directement sur `_add-keyring`, qui guide la création du compte Bitwarden (gratuit, mot de passe maître à noter hors-ligne, 2FA), le login et le premier déverrouillage. Langage non-tech.
- `locked`/`expired` (compte connecté mais coffre fermé) → ouvrir : `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" unlock` (bloquant).

> **Ton coffre-fort de clés** : un endroit chiffré où je range tes clés d'accès (base de données, email, hébergement…). Tu tapes ton mot de passe maître une fois par jour, et ensuite je m'en sers sans que tu aies à recopier quoi que ce soit. ⚠️ Ce mot de passe maître n'est récupérable par personne - note-le hors-ligne.

Re-confirmer `vault.mjs status` = `unlocked` avant de continuer.

---

## Étape 4 - Rapport et proposition

Présenter un rapport clair :

> **Ton environnement :**
>
> ✅ Node.js - vX.X.X
> ✅ pnpm - vX.X.X
> ✅ Git - vX.X.X
> ❌ GitHub CLI - non installé
> ❌ Vercel CLI - non installé
> ❌ Wrangler CLI - non installé
> 🔒 Coffre-fort - prêt / à configurer
> 🔑 Cloudflare / Neon / Resend (clés du coffre), à collecter (Étapes 4, 7 et 7bis)

### Cloudflare token (à faire AVANT le script CLIs)

⚠️ Le token Cloudflare doit être configuré **avant** de lancer le script CLIs, parce que `wrangler` détecte l'env var au moment de son install/usage. Si le token manque ou est invalide, demander d'abord :

> Pour Cloudflare, j'ai besoin d'un **API token** (un seul, qui sert pour DNS, Workers, R2, et Email Routing). Voici comment me le générer en 2 minutes :
>
> **0. D'abord, connecte-toi à Cloudflare**
> Va sur **https://dash.cloudflare.com** - si tu n'as pas de compte, crée-en un (gratuit, ~1 min). Sinon, connecte-toi.
>
> **1. Génère le token**
> Une fois connecté, va sur **https://dash.cloudflare.com/profile/api-tokens**
>
> 2. Clique **"Create Token"** → **"Create Custom token"** → **"Get started"**
> 3. **Token name** : `Claude Code`
> 4. **Permissions** (clique "+ Add more" pour chaque ligne supplémentaire) :
>    - Account · Workers Scripts · Edit
>    - Account · Workers R2 Storage · Edit
>    - Account · Workers AI · Read
>    - Account · Email Routing Addresses · Edit
>    - Account · Account Settings · Read
>    - Account · Account Analytics · Read
>    - User · User Details · Read
>    - User · Memberships · Read
>    - Zone · Zone · Edit
>    - Zone · DNS · Edit
>    - Zone · Email Routing Rules · Edit
>    - Zone · Cache Purge · Purge
> 5. **Account Resources** : Include All accounts
> 6. **Zone Resources** : Include All zones
> 7. Clique **"Continue to summary"** → **"Create Token"**
> 8. Copie le token affiché - **une fenêtre va s'ouvrir pour que tu le colles** (je ne le vois jamais)

Le ranger dans le coffre (saisie masquée dans une fenêtre, hors du contexte Claude) :
```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name CLOUDFLARE --service Cloudflare --fields "api_token:secret"
```

Puis **valider** le token (lu depuis le coffre, jamais affiché) :
```bash
CFTOK=$(node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get CLOUDFLARE api_token)
curl -s -H "Authorization: Bearer $CFTOK" https://api.cloudflare.com/client/v4/user/tokens/verify | grep -q '"success":true' && echo "VALID" || echo "INVALID"
```
- **VALID** → ✅ Cloudflare prêt (token dans le coffre).
- **INVALID** → re-proposer (token mal copié / permissions incomplètes) : relancer le `add` pour écraser, puis re-valider.

**Wrangler** : `scripts/wrangler-env-init.mjs` lit désormais le token depuis le coffre (`CLOUDFLARE.api_token`) et l'exporte en env pour la session avant d'appeler wrangler. *(À mettre à jour en cohérence si ce n'est pas encore le cas - voir note en fin de skill.)*

⚠️ **Vérifier le compte Wrangler après login** (au cas où l'user a déjà un Wrangler logué dans un AUTRE compte) :

```bash
eval "$(node "$PLUGIN_DIR/scripts/wrangler-env-init.mjs")"
wrangler whoami 2>&1 | head -8
```

Si l'email affiché ne correspond pas au compte sur lequel le token a été créé → orienter l'utilisateur vers `wrangler logout` puis `wrangler login` pour resynchroniser.

- Si INVALID → re-demander à l'utilisateur (peut-être qu'il a mal copié, ou que les permissions sont incomplètes - re-vérifier le checklist ci-dessus).

#### Alerte email R2 - Worker quota-monitor (auto, en fin de /start)

Une fois **toutes les autres dépendances configurées** (Wrangler authentifié, Brevo configuré avec au moins un sender vérifié), lancer le script idempotent qui déploie un Worker Cloudflare mutualisé pour surveiller les quotas et notifier par email via Brevo :

```bash
node "$PLUGIN_DIR/scripts/ensure-quota-monitor-worker.mjs"
```

**Pourquoi un Worker custom plutôt que les "Billing Alerts" natives de Cloudflare** : les Billing Alerts de Cloudflare sont réservées aux plans Pro+, et l'API CF est sous-documentée pour les comptes free (la première version utilisait `billing_usage_alert` mais elle a déclenché des fausses alertes à cause d'un format de seuil ambigu). Le Worker fait exactement ce qu'on veut : check quotidien via l'API GraphQL CF, email via Brevo si dépassement. Mutualisé sur le compte (1 seul slot Cloudflare consommé pour tous les projets).

**Ce que ça surveille (initialement)** :
- Cloudflare R2 storage : seuil 9 GB sur les 10 GB du free tier (configurable via `--threshold-gb=`)

Sortie JSON du script :
- `created` → mentionner brièvement : *"Au passage, j'ai déployé un Worker Cloudflare qui surveille ton storage R2 quotidiennement et t'enverra un mail (via Brevo) si tu approches les 10 GB du free tier."*
- `already_present` → ne rien dire (silencieux).
- `needs_brevo_sender` → demander à l'utilisateur de vérifier un sender sur https://app.brevo.com/senders (lien retourné dans `howTo`), puis re-lancer le script. Ne pas bloquer si l'utilisateur refuse - juste continuer (le worker pourra être déployé plus tard via `/quotas`).
- `needs_prereq` → un prérequis manque (Wrangler, BREVO_API_KEY, CLOUDFLARE_API_TOKEN). Signaler à l'utilisateur, ne pas bloquer.
- `error` → l'ignorer, ce n'est pas critique.

### CLIs manquantes

Si des CLIs (GitHub, Vercel, Wrangler) sont manquantes ou non connectées, proposer :

> Je peux installer et connecter les CLI manquantes automatiquement :
> - **GitHub CLI** - pour créer les repos Git
> - **Vercel CLI** - pour déployer ton app
> - **Wrangler CLI** - pour Cloudflare (Workers + R2). Pas de login séparé : il utilise le token du coffre.
>
> Un script va s'ouvrir dans une nouvelle fenêtre et tout faire dans l'ordre : pour chaque CLI, il installe puis te connecte avant de passer à la suivante.
>
> **Je lance ?**

⚠️ **Attendre impérativement la validation de l'utilisateur avant de continuer.**

Ne lister que les CLIs effectivement manquantes ou non connectées. (Plus de CLI Resend : l'email passe par l'API Resend avec la clé du coffre, collectée à l'Étape 7bis.)

### Tout est déjà installé et connecté

Si tout est OK, sauter directement à l'étape 6.

---

## Étape 5 - Lancement du script CLIs

Une fois l'utilisateur a validé, exécuter le script dédié du plugin selon l'OS.

Déterminer le chemin du plugin :
```bash
PLUGIN_DIR="$HOME/.claude/plugins/marketplaces/local-desktop-app-uploads/hypervibe"
```

### Windows

```bash
powershell.exe -ExecutionPolicy Bypass -File "${PLUGIN_DIR}/scripts/setup-clis-windows.ps1"
```

Le script ouvre une fenêtre CMD qui installe + login chaque CLI séquentiellement (déjà installé / déjà connecté → skip). Détails techniques (escape CMD, séquence) commentés en tête du `.ps1`.

> Une fenêtre vient de s'ouvrir. Elle installe et connecte chaque outil un par un. Suis les instructions à l'écran (un navigateur s'ouvrira pour chaque login). Reviens ici quand tu vois "Reviens dans Claude pour continuer."

### macOS

```bash
chmod +x "${PLUGIN_DIR}/scripts/setup-clis-mac.sh"
bash "${PLUGIN_DIR}/scripts/setup-clis-mac.sh"
```

Le script ouvre un Terminal macOS et traite chaque CLI séquentiellement.

> Un terminal vient de s'ouvrir. Il installe et connecte chaque outil un par un. Suis les instructions à l'écran. Reviens ici quand tu vois "Reviens dans Claude pour continuer."

⚠️ **RÈGLE ABSOLUE** (Windows & Mac) : après avoir lancé le script, **NE RIEN FAIRE** jusqu'à ce que l'utilisateur revienne confirmer explicitement que c'est terminé. Le script est autonome - Claude ne doit pas interférer.

---

## Étape 6 - Vérification finale

⚠️ **RÈGLE ABSOLUE** : Peu importe ce que dit l'utilisateur ("c'est bon", "fini", "j'ai fait Ctrl+C", "ça a planté", "j'ai fermé la fenêtre"), **toujours** exécuter les commandes de vérification ci-dessous avant de conclure quoi que ce soit. Ne JAMAIS supposer qu'un outil est OK sur la base d'une confirmation verbale - le script peut avoir été interrompu, un login peut avoir échoué, etc.

### Vérifications obligatoires

Exécuter **toutes** ces commandes et lire attentivement la sortie de **chacune** :

```bash
export PATH="$PATH:/c/Program Files/GitHub CLI:/c/Program Files/nodejs:/c/Users/$USERNAME/AppData/Roaming/npm"
node --version 2>/dev/null
pnpm --version 2>/dev/null
git --version 2>/dev/null
gh --version 2>/dev/null
gh auth status 2>/dev/null
vercel --version 2>/dev/null
vercel whoami 2>/dev/null
wrangler --version 2>/dev/null
wrangler whoami 2>/dev/null
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" status 2>/dev/null
CFTOK=$(node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get CLOUDFLARE api_token 2>/dev/null) && curl -s -H "Authorization: Bearer $CFTOK" https://api.cloudflare.com/client/v4/user/tokens/verify | grep -o '"success":[a-z]*'
```

Pour **Neon** : plus de détection MCP. Vérifier que la clé est dans le coffre : `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get NEON api_key >/dev/null 2>&1 && echo neon-ok || echo neon-missing` (collectée à l'Étape 7 si absente).

Pour **Resend** : `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get RESEND api_key >/dev/null 2>&1 && echo resend-ok || echo resend-missing` (collectée à l'Étape 7bis si absente).

Pour le **coffre-fort** : `vault.mjs status` doit dire `unlocked`. Si `locked`/`expired` → déverrouiller (`launch.mjs unlock`).

Pour Wrangler : `wrangler whoami` doit afficher l'email du compte Cloudflare. S'il dit "not authenticated" → le token n'est pas vu : vérifier que `wrangler-env-init.mjs` lit bien le coffre (il exporte `CLOUDFLARE_API_TOKEN` depuis l'item `CLOUDFLARE` avant d'appeler wrangler). Si `wrangler whoami` réussit ET `tokens/verify` = `"success":true` → ✅ Cloudflare prêt.

### Classement strict de chaque outil

Pour chaque outil, déterminer l'état réel à partir de la sortie des commandes :
- ✅ **installé + connecté** (la commande `whoami` ou `auth status` retourne un user/email)
- ⚠️ **installé mais pas connecté** (`--version` OK mais `whoami` échoue ou dit "not logged in")
- ❌ **non installé** (`--version` échoue avec "command not found" ou équivalent)

**Ne jamais cocher ✅ un outil qui a répondu par une erreur, un timeout, ou "not logged in".** Une version affichée ne suffit pas : il faut aussi le login pour les CLIs qui en ont besoin (gh, vercel) OU le token Cloudflare (du coffre) pour wrangler.

### Présentation du rapport (obligatoire)

Afficher un rapport exhaustif basé **strictement** sur ce qui a été détecté :

> **Environnement :**
>
> ✅ Node.js : vX.X.X
> ✅ pnpm : vX.X.X
> ✅ Git : vX.X.X
> ⚠️ GitHub CLI : installé mais pas connecté
> ❌ Vercel CLI : non installé
> ✅ Wrangler CLI + token Cloudflare (coffre) : prêt
> ✅ Coffre-fort : opérationnel (déverrouillé)
> 🔑 Neon : clé dans le coffre
> 🔑 Resend : clé dans le coffre

**Ligne "Coffre-fort", à afficher selon l'état réel détecté** (même logique ✅/⚠️/❌ que les CLIs, basée sur `vault.mjs status`) :
- ✅ **opérationnel (déverrouillé)** : `vault.mjs status` = `unlocked`.
- ⚠️ **installé mais verrouillé** : `vault.mjs status` = `locked` ou `expired` (compte connecté, coffre fermé). Action : `launch.mjs unlock`.
- ❌ **pas encore installé** : `bw` absent ou `bw status` = `unauthenticated` (pas de compte). Action : repasser par l'Étape 3bis (`install-bw.mjs` + `_add-keyring`).

Le coffre déverrouillé (✅) est un **prérequis bloquant** (cf. Branchement strict ci-dessous) : ne jamais afficher ✅ si `vault.mjs status` n'a pas explicitement répondu `unlocked`.

### Branchement strict

- **Si ET SEULEMENT SI les 6 essentiels (Node, pnpm, Git, GitHub CLI connecté, Vercel connecté, Wrangler+token Cloudflare) sont ✅** ET le coffre déverrouillé → passer à l'étape 8. Noter l'état de Neon et Resend sans bloquer.
- **Sinon (même un seul outil manquant ou non connecté)** → rester ici, **NE JAMAIS dire "tout est installé et connecté"**, **NE JAMAIS passer à l'étape 8**.

### Cas : script interrompu ou installation partielle

Si la vérification révèle des outils manquants (cas typique : l'utilisateur a fait Ctrl+C, fermé la fenêtre, le script a crashé, ou un login a été refusé), procéder ainsi :

1. **Lister précisément** ce qui a été fait et ce qui reste, en reprenant l'ordre du script (GitHub → Vercel → Wrangler) :

   > Le script a été interrompu avant la fin. Voici où on en est :
   >
   > ✅ GitHub CLI - installé et connecté
   > ⚠️ Vercel CLI - installé mais pas connecté
   > ❌ Wrangler CLI - pas encore installé
   >
   > Il reste 1 chose à faire.

2. **Proposer une action concrète** - par défaut, relancer le script (il détecte ce qui est déjà OK et skip, donc c'est 100% safe) :

   > Je peux :
   > - **Relancer le script** (il reprend là où il s'est arrêté, sans toucher à ce qui est déjà OK) - recommandé
   > - OU installer/connecter les outils manquants à la main si tu préfères
   >
   > **On fait quoi ?**

3. **Attendre la validation** avant toute action. Une fois la correction faite, **revenir à l'Étape 6** (revérifier toutes les commandes) - ne jamais sauter directement à l'étape 8.

---

## Étape 7 - Clé Neon API dans le coffre-fort

La clé API Neon sert au provisioning (`/add-db`) et aux **sauvegardes automatiques** (`add-backup-db`). On la range dans le coffre (item `NEON`, champ `api_key`), **une fois par machine**. Optionnel ici - si l'user ne compte pas faire de DB tout de suite, il peut passer (elle sera demandée à la première `/add-db`).

### Vérifier si la clé est déjà dans le coffre

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get NEON api_key >/dev/null 2>&1 && echo "have-key" || echo "missing-key"
```

Si `have-key` → afficher *"✅ Ta clé Neon est déjà dans ton coffre-fort"* et passer à Étape 8.

Si `missing-key` → ouvrir la page (best-effort) et guider :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/open-url.mjs" "https://console.neon.tech/app/settings/api-keys" 2>/dev/null
```

> **Pour pouvoir créer des bases de données**, j'ai besoin d'une clé Neon (une seule fois - je la range dans ton coffre-fort).
>
> 1. Sur la page qui vient de s'ouvrir, clique **Create new API key**, nomme-la `claude-code`.
> 2. **Copie la clé** (affichée une seule fois).
> 3. Une fenêtre va s'ouvrir : colle-la dedans (saisie masquée, je ne la vois jamais).
>
> *(Pas besoin maintenant si tu ne comptes pas créer de DB tout de suite - je te la redemanderai à ta première `/add-db`.)*

La ranger dans le coffre :
```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name NEON --service Neon --fields "api_key:secret"
```

Confirmer :

> ✅ Ta clé Neon est dans ton coffre-fort. Tu n'auras plus jamais à la retaper. Les sauvegardes automatiques s'activeront toutes seules à chaque `/add-db`.

---

## Étape 7bis : Clé Resend (email) dans le coffre-fort

La clé API Resend sert à l'envoi d'emails (`/add-email`, page contact, notifications). On la range dans le coffre (item `RESEND`, champ `api_key`), une fois par machine.

### Vérifier si la clé est déjà dans le coffre

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get RESEND api_key >/dev/null 2>&1 && echo "have-key" || echo "missing-key"
```

Si `have-key` → afficher *"✅ Ta clé Resend est déjà dans ton coffre-fort"* et passer à l'Étape 8.

Si `missing-key` → ouvrir la page (best-effort) et guider :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/open-url.mjs" "https://resend.com/api-keys" 2>/dev/null
```

> **Pour pouvoir envoyer des emails depuis tes apps**, j'ai besoin d'une clé Resend (une seule fois, je la range dans ton coffre-fort).
>
> 1. Sur la page qui vient de s'ouvrir, clique **Create API Key**, nomme-la `claude-code`, laisse **Permission** sur **Full access**.
> 2. **Copie la clé** (`re_...`, affichée une seule fois).
> 3. Une fenêtre va s'ouvrir : colle-la dedans (saisie masquée, je ne la vois jamais).

La ranger dans le coffre :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name RESEND --service Resend --fields "api_key:secret"
```

Valider (lue du coffre, jamais affichée) :

```bash
RKEY=$(node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get RESEND api_key)
curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $RKEY" https://api.resend.com/domains | grep -q 200 && echo "VALID" || echo "INVALID"
```

> ✅ Ta clé Resend est dans ton coffre-fort. `/add-email` l'utilisera directement.

---

## Étape 8 - Présentation rapide

> **Tout est bon !** Tu peux lancer ton premier projet avec :
>
> `/bootstrap` - Décris ce que tu veux créer, je m'occupe du reste.
>
> 💡 **Tip** : si tu veux comprendre comment tout fonctionne avant de te lancer (la stack technique, les différentes commandes du plugin, le déploiement, etc.), lance `/prof` - c'est un mode pédagogique qui t'explique tout en langage simple.

---

## Étape 9 - Règles globales pour Claude Code

Avant de finir, on s'assure que Claude Code (sur cette machine) a un ensemble de règles dans son CLAUDE.md global. Ces règles s'appliquent à tous les projets - elles évitent les pièges classiques (builds inutiles, déploiements involontaires, `any` en TypeScript, oubli du responsive mobile-first, etc.).

⚠️ **Règles conditionnelles** :
- **Neon** → passer **toujours** `--with-neon` (ajoute la règle "Neon = API REST + clé du coffre + helper run-sql").
- Si **Gitleaks** a été installé (`OK` ou `INSTALLED` à l'Étape 3, pas `ERROR`) → passer `--with-gitleaks` (ajoute la règle expliquant le hook global et comment bypass un faux positif).

Lance ce script - il crée le fichier `~/.claude/CLAUDE.md` s'il manque, et y maintient un bloc délimité par `<!-- hypervibe:rules -->` … `<!-- /hypervibe:rules -->`. Idempotent : chaque règle a son propre marker `<!-- rule:<id> -->`, donc relancer `/start` plus tard n'ajoutera QUE les règles manquantes (sans toucher à celles déjà présentes, même si tu les as personnalisées).

```bash
PLUGIN_DIR="$HOME/.claude/plugins/marketplaces/local-desktop-app-uploads/hypervibe"
# Construis la liste des flags selon les capabilities détectées aux étapes 2 et 3.
FLAGS=(--with-neon)   # Neon = toujours REST + coffre désormais
# Si Gitleaks a été installé à l'Étape 3 (status_gitleaks = "ok" ou "installed") :
[ "$STATUS_GITLEAKS" = "ok" ] || [ "$STATUS_GITLEAKS" = "installed" ] && FLAGS+=(--with-gitleaks)
node "$PLUGIN_DIR/scripts/update-global-claude-md.mjs" "${FLAGS[@]}"
```

(Toujours passer `--with-neon`. Pour gitleaks : si le script a affiché `OK`/`INSTALLED` → ajoute `--with-gitleaks`, sinon non.)

Selon le résultat affiché par le script :

- **`no-change`** → ne dis rien à l'utilisateur, passe à l'étape 10.
- **`created`** → annonce :

  > J'ai ajouté un bloc de règles globales à ton CLAUDE.md (`~/.claude/CLAUDE.md`) qui s'appliqueront à tous tes projets : pas de `pnpm build` pour vérifier le code, pas de `git push` ou déploiement sans ton accord, TypeScript jamais `any`, responsive mobile-first, et plusieurs autres conventions web.

- **`upgraded`** → annonce :

  > J'ai mis à jour le bloc de règles globales dans ton CLAUDE.md (`~/.claude/CLAUDE.md`) - l'ancien format (sans markers par règle) a été remplacé par la version actuelle.

- **`updated +N`** (où N est un nombre) → annonce :

  > J'ai ajouté N nouvelle(s) règle(s) à ton CLAUDE.md global (`~/.claude/CLAUDE.md`). Les règles que tu avais déjà n'ont pas été modifiées.

---

## Étape 10 - Conclusion

> **C'est prêt ! ✨** À toi de jouer.
