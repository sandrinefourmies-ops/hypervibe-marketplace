<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _dns-resend
description: "Internal skill called by /add-domain. Configures a custom domain in Resend for professional email sending via the Resend REST API (curl + key from the vault). Adds the DNS records (SPF, DKIM, MX bounce) via the Cloudflare REST API (curl + Cloudflare token from the vault). No Resend CLI. Not meant to be called directly by users."
user-invocable: false
---

# DNS Resend - Configurer un domaine d'envoi email (API REST)

Skill interne appelée par `/add-domain`. Configure un domaine personnalisé dans Resend pour que les emails partent de `contact@mondomaine.fr` au lieu de `onboarding@resend.dev`. **Plus de CLI Resend** : tout passe par l'API REST `https://api.resend.com` avec la clé du coffre-fort.

**Prérequis :** le domaine est déjà connecté à Vercel, le DNS est géré par Cloudflare, et le coffre contient les clés `RESEND.api_key` et `CLOUDFLARE.api_token`.

## Préambule - clés depuis le coffre

```bash
VAULT="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs"
RTOK=$(node "$VAULT" get RESEND api_key); RC=$?       # clé Resend (read+write)
CFTOK=$(node "$VAULT" get CLOUDFLARE api_token)        # token Cloudflare
```
Pour chaque `get`, appliquer le pattern `_get-secret` : `RC` 2/3 → unlock puis retry ; `RC` 4 → la clé n'est pas dans le coffre, proposer `launch.mjs add` (Resend : `--name RESEND --service Resend --fields "api_key:secret"` ; Cloudflare : `--name CLOUDFLARE --service Cloudflare --fields "api_token:secret"`). **Ne jamais afficher `$RTOK`/`$CFTOK`.**

---

## Étape 1 - Vérifier les prérequis

`_check-deps email` pour confirmer le provider :
```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" email)
email_provider=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).email.provider || 'none')")
```
Spécifique à **Resend** : si `email_provider !== "resend"` → abort (la skill appelante a normalement fait le check). La présence de la clé Resend est garantie par le préambule (sinon `get` renvoie RC 4 → on la fait ajouter).

---

## Étape 2 - Créer le domaine dans Resend (API)

```bash
curl -s -X POST "https://api.resend.com/domains" \
  -H "Authorization: Bearer $RTOK" -H "Content-Type: application/json" \
  -d '{"name":"<domaine>","region":"eu-west-1"}'
```
(Région par défaut `eu-west-1` pour FR/EU ; sinon `us-east-1`, `sa-east-1`, `ap-northeast-1`.)

La réponse JSON contient :
- `id` : l'ID Resend du domaine (à conserver pour Étape 4)
- `records[]` : chaque record a `type` (TXT/MX), `name`, `value`, et `priority` (MX). Typiquement : 1 TXT SPF (racine, `v=spf1 include:amazonses.com ~all`), 1 TXT DKIM (`resend._domainkey.<domaine>`, `p=...`), 1 MX bounce (priorité 10, `feedback-smtp.<region>.amazonses.com`).

Extraire et stocker ces records.

---

## Étape 3 - Ajouter les records DNS via l'API Cloudflare (curl)

### 3.a - Zone ID
```bash
ZONE_ID=$(curl -s -H "Authorization: Bearer $CFTOK" \
  "https://api.cloudflare.com/client/v4/zones?name=<domaine>" \
  | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.result?.[0]?.id || '');")
```
Vide → erreur (la zone doit exister, `/add-domain` l'a créée). Abort.

### 3.b - Ajouter chaque record retourné par Resend

**TXT** (SPF, DKIM) :
```bash
curl -s -X POST -H "Authorization: Bearer $CFTOK" -H "Content-Type: application/json" \
  -d "{\"type\":\"TXT\",\"name\":\"<name>\",\"content\":\"<value>\",\"ttl\":3600,\"proxied\":false}" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/dns_records"
```
**MX** (bounce) :
```bash
curl -s -X POST -H "Authorization: Bearer $CFTOK" -H "Content-Type: application/json" \
  -d "{\"type\":\"MX\",\"name\":\"<name>\",\"content\":\"<value>\",\"priority\":<priority>,\"ttl\":3600,\"proxied\":false}" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/dns_records"
```
**⚠️ Toujours `\"proxied\":false`** pour les records d'authentification email. **Doublons** (erreur 81057) : si identique → skip ; sinon PUT sur le record existant (récupérer son ID via GET `?name=<name>`).

---

## Étape 4 - Déclencher la vérification dans Resend (API)

Attendre ~15 s (propagation DNS), puis :
```bash
curl -s -X POST "https://api.resend.com/domains/<id>/verify" -H "Authorization: Bearer $RTOK"
```
Poller le statut :
```bash
curl -s "https://api.resend.com/domains/<id>" -H "Authorization: Bearer $RTOK" \
  | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).status)"
```
`status` doit passer à `verified`. Si `pending` → attendre 30 s, réessayer jusqu'à 3 fois. Toujours pending :

> La vérification est en cours mais les DNS n'ont pas encore propagé (jusqu'à quelques minutes). Tu peux vérifier sur https://resend.com/domains.

---

## Étape 5 - Mettre à jour le projet

1. `_push-env-vars` avec `RESEND_FROM_EMAIL=contact@<domaine>` (met à jour `.env` local ET Vercel, idempotent).
2. Mettre à jour le CLAUDE.md si l'email d'expédition y est mentionné.
3. Informer :

> ✅ **Domaine connecté à Resend !** Tes emails partiront de `contact@<domaine>` au lieu de `onboarding@resend.dev`.
>
> Si la vérification DNS est encore en cours, les emails ne partiront pas tant qu'elle n'est pas terminée.

Rendre la main à `/add-domain`.
