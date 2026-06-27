<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _get-secret
description: Internal pattern for reading a secret from the user's Bitwarden vault inside any skill. Defines the canonical Bash idiom (read into a shell variable, never print) plus the auto-unlock orchestration (if the vault is locked or the 12h session expired, open the unlock window, then retry). Referenced by every skill that consumes a global key from the vault (Cloudflare, Neon, Hostinger, Resend/Brevo, registrar tokens, Anthropic). Not meant to be invoked directly by users.
---

# _get-secret - lire un secret du vault (pattern interne)

Toute skill qui a besoin d'une **clé globale** (Cloudflare, Neon, Hostinger, Resend/Brevo, token registrar, Anthropic…) lit la valeur depuis le vault Bitwarden via ce pattern. **Ne jamais** demander la clé à l'utilisateur si elle est dans le vault, ni l'afficher.

## Règle d'or

La valeur d'un secret **ne doit jamais entrer dans le contexte Claude** : pas de `echo`, pas de print, pas de "tool output". On la lit dans une **variable shell** et on l'utilise **dans le même appel Bash** (curl, etc.).

## Ne jamais pré-vérifier l'état du coffre

**N'appelle PAS `bw status` (ni rien d'autre) pour « vérifier si le coffre est ouvert » avant de lire.** `bw status` affiche toujours `locked` même quand le coffre est ouvert (le démon `bw` n'a pas de session propre) : tu conclurais à tort qu'il faut déverrouiller. La **seule** façon correcte de savoir si une lecture est possible, c'est de **faire la lecture** : lance directement `node "$VAULT" get <ITEM> <FIELD>` et **agis sur son code de sortie** (table ci-dessous). Le get valide lui-même la session (vraie lecture du coffre avec le token) et distingue proprement « session à re-déverrouiller » (3) de « clé absente » (4).

## Le workhorse

Depuis n'importe quelle skill, `CLAUDE_SKILL_DIR` pointe sur le dossier de cette skill ; les scripts vault sont donc à `../../scripts/vault/` :

```
VAULT="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs"
LAUNCH="${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs"
```

`node "$VAULT" get <ITEM> <FIELD>` écrit la valeur sur stdout (sans newline) et renvoie un **code de sortie** :

| Code | Sens | Action |
|---|---|---|
| 0 | OK | utiliser la valeur |
| 2 | vault verrouillé (pas de session) | unlock puis retry |
| 3 | session expirée (>12h) | unlock puis retry |
| 4 | item absent | proposer à l'user de l'ajouter (voir plus bas) |
| 5 | champ absent | item existe mais pas ce champ - vérifier le nom du champ |

## Pattern Bash canonique (à recopier dans les skills)

```bash
VAULT="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs"
VAL=$(node "$VAULT" get CLOUDFLARE api_token); RC=$?
if [ $RC -eq 0 ]; then
  # Utiliser $VAL directement, ici, sans jamais l'afficher :
  curl -s -H "Authorization: Bearer $VAL" https://api.cloudflare.com/client/v4/...
fi
echo "rc=$RC"   # on ne logge QUE le code, jamais $VAL
```

## Auto-unlock (si RC = 2 ou 3)

Quand `RC` vaut 2 ou 3, prévenir l'utilisateur **dans le chat** puis ouvrir la fenêtre d'unlock (bloquante), et **réessayer** :

> "Ton coffre-fort est verrouillé - une fenêtre va s'ouvrir pour ton mot de passe maître."

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" unlock   # bloque jusqu'à fermeture de la fenêtre
# puis refaire le get
VAL=$(node "$VAULT" get CLOUDFLARE api_token); RC=$?
```

Le mot de passe maître se tape **dans la fenêtre**, jamais dans le chat. La session reste valide 12h (un seul unlock par jour).

## Clé absente (RC = 4)

L'item n'est pas encore dans le vault. Proposer de l'ajouter (la valeur sera saisie dans une fenêtre masquée, jamais via Claude) :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name CLOUDFLARE --service Cloudflare --fields "api_token:secret"
```

Pour une clé multi-champs (ex. Qonto) : `--fields "api_key:secret,slug:text"`.

## Conventions de nommage des items (folder `Global`)

| Item | Champ(s) | Service |
|---|---|---|
| `CLOUDFLARE` | `api_token` | Cloudflare |
| `NEON` | `api_key` | Neon |
| `HOSTINGER` | `api_token` | Hostinger |
| `ANTHROPIC` | `api_key` | Anthropic (agents) |
| `RESEND` / `BREVO` | `api_key` | Email |

Si le vault n'est pas du tout configuré (pas de `bw`, pas de compte), c'est `_add-keyring` qui pose tout - l'orienter vers cette skill.
