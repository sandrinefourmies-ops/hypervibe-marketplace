<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _dns-hostinger
description: Internal - change a Hostinger-registered domain's nameservers to point to Cloudflare, via the Hostinger REST API (curl + API token from the Bitwarden vault). No MCP. Triggered by /add-domain when the registrar is Hostinger.
user-invocable: false
allowed-tools: Read Edit Write Bash
---

# _dns-hostinger - Pointer un domaine Hostinger vers Cloudflare (API REST)

Input : `<domain>`, `<ns1_cloudflare>`, `<ns2_cloudflare>`. Job : changer les nameservers du domaine chez Hostinger pour pointer vers Cloudflare, **via l'API REST Hostinger**. Le token API vit dans le coffre-fort (item `HOSTINGER`, champ `api_token`). Puis retour à `/add-domain`.

> Scripts : `VAULT="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs"`, `LAUNCH="${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs"`. Endpoint : base `https://developers.hostinger.com/api`, auth `Authorization: Bearer <token>`.

## Étape 1 - Récupérer le token Hostinger depuis le coffre

Suivre le pattern `_get-secret` (lecture en variable shell, jamais d'affichage, auto-unlock) :

```bash
VAULT="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs"
TOK=$(node "$VAULT" get HOSTINGER api_token 2>/dev/null); RC=$?
```

Traiter `RC` :
- **0** → on a le token, passer à l'Étape 2.
- **2 ou 3** (coffre verrouillé / session expirée) → prévenir l'user ("ton coffre-fort est verrouillé, une fenêtre va s'ouvrir"), lancer `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" unlock` (bloquant), puis refaire le `get`.
- **4** (clé Hostinger pas encore dans le coffre) → l'ajouter (voir Étape 1bis), puis refaire le `get`.

### Étape 1bis - Ajouter le token Hostinger au coffre (si RC=4)

> Pour gérer ton domaine, j'ai besoin de ta clé API Hostinger (une seule fois - je la range dans ton coffre-fort).
>
> 1. Va sur **https://hpanel.hostinger.com/api**
> 2. Clique **"Create API Token"**, nomme-le `Claude Code`, copie-le.
> 3. Une fenêtre va s'ouvrir : colle la clé dedans (saisie masquée, je ne la vois jamais).

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name HOSTINGER --service Hostinger --fields "api_token:secret"
```

Puis refaire le `get` de l'Étape 1.

## Étape 2 - Changer les nameservers (PUT)

```bash
curl -s -o /tmp/hns.json -w "%{http_code}" -X PUT \
  -H "Authorization: Bearer $TOK" -H "Content-Type: application/json" \
  "https://developers.hostinger.com/api/domains/v1/portfolio/<domain>/nameservers" \
  -d "{\"ns1\":\"<ns1_cloudflare>\",\"ns2\":\"<ns2_cloudflare>\"}"
```

- **HTTP 200/2xx** → succès, passer à l'Étape 3.
- **401/403** → token invalide/expiré : proposer de le re-saisir (Étape 1bis avec re-paste), ou mode manuel (Étape 4).
- **404** → le domaine n'est pas dans ce compte Hostinger : vérifier l'orthographe / le bon compte, sinon mode manuel.
- **422/autre** → afficher le message d'erreur de `/tmp/hns.json` et basculer en mode manuel.

## Étape 3 - Vérifier

```bash
curl -s -H "Authorization: Bearer $TOK" -H "Accept: application/json" \
  "https://developers.hostinger.com/api/domains/v1/portfolio/<domain>" \
  | python -c "import json,sys; print(json.load(sys.stdin).get('name_servers',{}))"
```

Confirmer que `ns1`/`ns2` correspondent bien aux NS Cloudflare attendus.

## Étape 4 - Mode manuel (fallback si l'API échoue ou si l'user le demande)

> Va sur **hPanel** (Hostinger) → **Domaines** → ton domaine → **DNS / Nameservers** → **Change nameservers**, et remplace par :
> - `<ns1_cloudflare>`
> - `<ns2_cloudflare>`
>
> Dis-moi quand c'est fait.

## Retour à add-domain

> ✅ Nameservers du domaine `<domain>` pointés vers Cloudflare. Propagation : 5-30 min.
