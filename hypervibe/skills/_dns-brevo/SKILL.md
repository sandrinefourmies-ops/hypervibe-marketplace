<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _dns-brevo
description: "Internal skill called by /add-domain. Configures a custom domain in Brevo for professional email sending. Adds DNS records via Cloudflare REST API (curl + CLOUDFLARE_API_TOKEN). Not meant to be called directly by users."
user-invocable: false
---

# DNS Brevo - Configurer un domaine d'envoi email

Skill interne appelée par `/add-domain`. Configure un domaine personnalisé dans Brevo pour que les emails partent de `contact@mondomaine.fr` au lieu d'une adresse générique.

**Prérequis :** le domaine doit déjà être connecté à Vercel, et le DNS doit être géré par Cloudflare (le `CLOUDFLARE_API_TOKEN` doit être en place - validé par `_check-deps cloudflare` dans `/add-domain` juste avant).

**Architecture Cloudflare dans hypervibe** : toutes les opérations DNS passent par l'API REST Cloudflare via `curl` + le token. Pas de `flarectl`, pas de MCP.

---

## Étape 1 - Vérifier les prérequis

Invoke `_check-deps email` pour vérifier qu'un provider email est configuré :

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" email)
email_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).email.ok)")
email_provider=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).email.provider || 'none')")
```

Cette skill est spécifique à **Brevo**. Si `email_ok = false` OU `email_provider !== "brevo"` → abort (on ne continue pas).

---

## Étape 2 - Créer le domaine dans Brevo

Utiliser le MCP Brevo pour ajouter le domaine :

```
Appeler domains_create_domain avec :
  name = <domaine>
```

La réponse contient les records DNS à configurer (records TXT pour DKIM et SPF, et éventuellement un record CNAME pour le tracking).

Extraire et stocker ces informations.

---

## Étape 3 - Ajouter les records DNS via l'API Cloudflare (curl)

Le token `CLOUDFLARE_API_TOKEN` est déjà en place (validé par `_check-deps cloudflare` en amont).

### 3.a - Récupérer la zone ID

```bash
ZONE_ID=$(curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/zones?name=<domaine>" \
  | node -e "const d = JSON.parse(require('fs').readFileSync(0, 'utf8')); console.log(d.result?.[0]?.id || '');")
```

Si `ZONE_ID` est vide → abort (la zone doit exister, `/add-domain` l'a créée juste avant).

### 3.b - Ajouter chaque record DNS retourné par Brevo

Pour chaque record (type TXT/CNAME, name, value) retourné par `domains_create_domain` :

**Record TXT** (DKIM, SPF) :
```bash
curl -s -X POST -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"type\":\"TXT\",\"name\":\"<name>\",\"content\":\"<value>\",\"ttl\":3600,\"proxied\":false}" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/dns_records"
```

**Record CNAME** (tracking Brevo) :
```bash
curl -s -X POST -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"type\":\"CNAME\",\"name\":\"<name>\",\"content\":\"<value>\",\"ttl\":3600,\"proxied\":false}" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/dns_records"
```

**⚠️ Toujours `\"proxied\":false`** pour les TXT (authentification email) et les CNAME de tracking - le proxy Cloudflare interfère sinon.

---

## Étape 4 - Authentifier le domaine dans Brevo

Attendre 15 secondes pour laisser le temps aux DNS de se propager, puis demander à Brevo de vérifier :

```
Appeler domains_authenticate_domain avec :
  domainName = <domaine>
```

Si la vérification échoue (DNS pas encore propagé) :

> Les DNS ne sont pas encore propagés. J'attends 30 secondes et je réessaie...

Réessayer jusqu'à 3 fois avec 30 secondes d'intervalle. Si ça échoue toujours :

> La vérification est en cours mais les DNS n'ont pas encore propagé. Ça peut prendre quelques minutes. Tu peux vérifier le statut sur app.brevo.com → Senders, Domains & Dedicated IPs → Domains.

---

## Étape 5 - Mettre à jour le projet

1. Mettre à jour `CONTACT_EMAIL` (ou la variable email d'expédition du projet) dans `.env` :
```
CONTACT_EMAIL=contact@<domaine>
```

2. Invoquer `_push-env-vars` avec :
   - `CONTACT_EMAIL=contact@<domaine>`

Le helper met à jour `.env` local ET Vercel (production/preview/development) de façon idempotente.

3. Mettre à jour le CLAUDE.md si l'email d'expédition y est mentionné.

4. Informer l'utilisateur :

> ✅ **Domaine connecté à Brevo !** Tes emails partiront désormais de `contact@<domaine>`.
>
> Si la vérification DNS est encore en cours, les emails ne partiront pas tant qu'elle n'est pas terminée. Vérifie le statut sur app.brevo.com → Domains.

Rendre la main à `/add-domain`.
