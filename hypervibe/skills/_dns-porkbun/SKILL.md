<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _dns-porkbun
description: Internal - change a Porkbun-registered domain's nameservers to point to Cloudflare. Uses Porkbun's REST API v3 directly via curl with API key + secret (no CLI install). Triggered by /add-domain when the registrar is Porkbun.
user-invocable: false
allowed-tools: Read Edit Write Bash
---

# _dns-porkbun - Pointer un domaine Porkbun vers Cloudflare

Tu reçois en input : `<domain>`, `<ns1_cloudflare>`, `<ns2_cloudflare>`. Ton job : changer les nameservers du domaine chez Porkbun pour qu'ils pointent vers `<ns1_cloudflare>` et `<ns2_cloudflare>`. Tu reviens ensuite à `/add-domain`.

Pas d'installation de CLI nécessaire - l'API Porkbun v3 est un REST/JSON simple qu'on appelle en `curl`. Auth via deux clés (API key + Secret) passées dans le body de chaque requête (pas dans les headers).

## Étape 1 - Vérifier si les credentials Porkbun sont déjà en place

Porkbun demande **2 valeurs**, rangées dans le **coffre-fort** (item `PORKBUN`, champs `api_key` / `secret_key`) :
- `PORKBUN_API_KEY` (la clé publique, format `pk1_...`)
- `PORKBUN_SECRET_KEY` (la clé secrète, format `sk1_...`)

S'assurer que le coffre est ouvert (suivre `_ensure-vault`), charger les clés et tester avec leur endpoint `/ping` :

```bash
VAULT="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs"
export PORKBUN_API_KEY=$(node "$VAULT" get PORKBUN api_key 2>/dev/null)
export PORKBUN_SECRET_KEY=$(node "$VAULT" get PORKBUN secret_key 2>/dev/null)
if [ -n "$PORKBUN_API_KEY" ] && [ -n "$PORKBUN_SECRET_KEY" ]; then
  RESP=$(curl -s -X POST "https://api.porkbun.com/api/json/v3/ping" \
    -H "Content-Type: application/json" \
    -d "{\"apikey\":\"$PORKBUN_API_KEY\",\"secretapikey\":\"$PORKBUN_SECRET_KEY\"}")
  echo "$RESP" | grep -q '"status":"SUCCESS"' && echo "VALID" || echo "INVALID"
fi
```

- **Si `VALID`** → passer à Étape 3.
- **Sinon** → Étape 2.

## Étape 2 - Créer une paire de clés API Porkbun

Guider l'utilisateur :

> J'ai besoin d'une paire de clés API Porkbun (key + secret) pour changer les nameservers de ton domaine. Création en ~1 min :
>
> 1. Connecte-toi sur **https://porkbun.com**
> 2. En haut à droite, **Account** → **API Access** (ou direct : **https://porkbun.com/account/api**)
> 3. Saisis un nom (ex: `Claude Code`)
> 4. Clique **Create API Key**
> 5. Une boîte affiche **API Key** + **Secret API Key** - copie les **deux immédiatement**, le secret ne sera plus affiché ensuite
>
> Donne-moi les 2 valeurs (API Key + Secret).

Les ranger dans le **coffre-fort** une fois reçus (fenêtre à saisie masquée - les valeurs ne passent pas par le chat) :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name PORKBUN --service Porkbun --fields "api_key:secret,secret_key:secret"
```

Puis les charger dans la session courante :
```bash
export PORKBUN_API_KEY=$(node "$VAULT" get PORKBUN api_key)
export PORKBUN_SECRET_KEY=$(node "$VAULT" get PORKBUN secret_key)
```

Valider en rejouant le test de l'Étape 1.

## Étape 3 - ⚠️ Activer l'API Access sur le domaine spécifiquement

**Piège Porkbun spécifique** : avoir les clés API ne suffit pas. Chaque domaine que tu veux gérer en API doit avoir un **toggle "API Access" activé séparément**. Sans ça, tous les appels API sur ce domaine renverront une erreur.

Demander à l'utilisateur de le faire avant d'appeler le endpoint NS :

> Petite particularité Porkbun : chaque domaine a un toggle "API Access" qui doit être **activé manuellement** pour qu'on puisse le gérer via l'API. Une seule fois à faire :
>
> 1. Va sur **https://porkbun.com/account/domainsSpeedy** (ta liste de domaines)
> 2. Trouve `<domain>` → clique **Details** à droite
> 3. Trouve l'option **API Access** → bascule sur **ON**
> 4. Sauvegarde
>
> Dis-moi quand c'est fait.

Attendre confirmation explicite avant de continuer.

## Étape 4 - Changer les nameservers

Endpoint officiel (vérifié 2026-05-28 via l'OpenAPI spec Porkbun) :

```
POST https://api.porkbun.com/api/json/v3/domain/updateNs/<domain>
Content-Type: application/json

{
  "apikey": "<api_key>",
  "secretapikey": "<secret_key>",
  "ns": ["<ns1_cloudflare>", "<ns2_cloudflare>"]
}
```

Commande :

```bash
RESP=$(curl -s -X POST "https://api.porkbun.com/api/json/v3/domain/updateNs/<domain>" \
  -H "Content-Type: application/json" \
  -d "{
    \"apikey\":\"$PORKBUN_API_KEY\",
    \"secretapikey\":\"$PORKBUN_SECRET_KEY\",
    \"ns\":[\"<ns1_cloudflare>\",\"<ns2_cloudflare>\"]
  }")
echo "$RESP"
```

**Réponses possibles** :
- `{"status":"SUCCESS"}` → ✅ NS modifiés
- `{"status":"ERROR","message":"API access not enabled..."}` → l'utilisateur a oublié l'Étape 3 (toggle par domaine), retour à l'Étape 3
- `{"status":"ERROR","message":"Invalid API key..."}` → credentials cassés, retour à l'Étape 2

Vérification :

```bash
curl -s -X POST "https://api.porkbun.com/api/json/v3/domain/getNs/<domain>" \
  -H "Content-Type: application/json" \
  -d "{\"apikey\":\"$PORKBUN_API_KEY\",\"secretapikey\":\"$PORKBUN_SECRET_KEY\"}"
```

Doit retourner `{"status":"SUCCESS","ns":["<ns1>","<ns2>"]}`.

## Étape 5 - Mode manuel (UNIQUEMENT si l'utilisateur refuse l'API)

> Va sur **https://porkbun.com/account/domainsSpeedy** → clique **Details** à côté de `<domain>` → trouve la section **Authoritative Nameservers** → entre :
> - `<ns1_cloudflare>`
> - `<ns2_cloudflare>`
>
> Sauvegarde. Dis-moi quand c'est fait.

## Retour à add-domain

> ✅ Nameservers du domaine `<domain>` pointés vers Cloudflare. Propagation : 5-30 min.
