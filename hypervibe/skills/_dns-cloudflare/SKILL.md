<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _dns-cloudflare
description: Internal - handle the case where the user's domain registrar IS Cloudflare (Cloudflare Registrar). No nameserver change needed; just verify the zone exists via CF REST API. Triggered by /add-domain when the registrar is Cloudflare.
user-invocable: false
allowed-tools: Read Edit Write Bash
---

# _dns-cloudflare - Cas particulier : domaine déjà chez Cloudflare Registrar

Tu reçois en input : `<domain>`. Si le registrar du domaine est **Cloudflare lui-même**, aucun nameserver à changer - Cloudflare gère déjà le DNS du domaine. Tu vérifies juste que la zone existe et tu rends la main.

**Architecture Cloudflare dans hypervibe** : toutes les opérations DNS passent par l'API REST Cloudflare via `curl` + le token stocké en `CLOUDFLARE_API_TOKEN` (= `CF_API_TOKEN`). Pas de CLI `flarectl`, pas de MCP Cloudflare - juste `curl` et le token. `wrangler` est utilisé séparément pour Workers / R2 / D1 / KV.

## Étape 1 - Préflight : token Cloudflare valide ?

Invoke `_check-deps cloudflare` :

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" cloudflare)
cf_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).cloudflare.ok)")
```

**Si `cf_ok = false`** → abort et router vers `/start` :

> Pour gérer ton domaine via Cloudflare, j'ai besoin que ton compte Cloudflare soit connecté à ton ordi. Ce n'est pas encore fait. Lance `/start` - je t'aide à créer un token Cloudflare en 2 minutes, puis tu relances `/add-domain` et on reprend ici.

**Si `cf_ok = true`** → le token fonctionne, on continue.

## Étape 2 - Vérifier que la zone existe

```bash
curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/zones?name=<domain>" \
  | node -e "const d = JSON.parse(require('fs').readFileSync(0, 'utf8')); const z = d.result?.[0]; if (z) console.log('FOUND', z.id, z.status); else console.log('NOT_FOUND');"
```

- **Si `FOUND <zone_id> active`** → ✅ zone active. Stocker `<zone_id>` pour `add-domain`. Passer à "Retour à add-domain".
- **Si `FOUND <zone_id> pending`** → zone existe mais pas encore active (étrange si le registrar est CF, sauf si le DNS est délégué ailleurs). Avertir l'user et demander confirmation avant de continuer.
- **Si `NOT_FOUND`** → zone inexistante. Demander confirmation (peut-être que l'user a acheté le domaine via CF Registrar mais le DNS est délégué ailleurs) ; dans ce cas, créer la zone (voir Étape 3).

## Étape 3 - Créer la zone (si absente)

Récupérer d'abord l'`account_id` de l'user :

```bash
ACCOUNT_ID=$(curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/accounts" \
  | node -e "const d = JSON.parse(require('fs').readFileSync(0, 'utf8')); console.log(d.result?.[0]?.id || '');")
```

Puis créer la zone :

```bash
curl -s -X POST -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"<domain>\",\"account\":{\"id\":\"$ACCOUNT_ID\"},\"type\":\"full\"}" \
  "https://api.cloudflare.com/client/v4/zones" \
  | node -e "const d = JSON.parse(require('fs').readFileSync(0, 'utf8')); if (d.success) console.log('CREATED', d.result.id); else console.error('FAIL', JSON.stringify(d.errors));"
```

Stocker le nouveau `<zone_id>` retourné.

## Retour à add-domain

> ✅ Domaine `<domain>` géré par Cloudflare Registrar. Aucun changement de nameserver nécessaire - la zone est déjà active. On enchaîne sur la config DNS pour Vercel.

**Important** : signaler à `add-domain` que le NS change est skippé (le main flow doit pas attendre la propagation, on peut configurer les DNS records direct). Transmettre aussi la `<zone_id>` à `add-domain` pour ses appels curl suivants.
