<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _dns-namecheap
description: Internal - change a Namecheap-registered domain's nameservers to point to Cloudflare. Uses Namecheap's REST API directly via curl (no CLI install). Triggered by /add-domain when the registrar is Namecheap.
user-invocable: false
allowed-tools: Read Edit Write Bash
---

# _dns-namecheap - Pointer un domaine Namecheap vers Cloudflare

Tu reçois en input : `<domain>`, `<ns1_cloudflare>`, `<ns2_cloudflare>`. Ton job : changer les nameservers du domaine chez Namecheap. Tu reviens ensuite à `/add-domain`.

Pas d'installation de CLI nécessaire - l'API Namecheap est un endpoint REST simple (réponse XML) qu'on appelle en `curl` direct.

## ⚠️ Gate d'éligibilité Namecheap (à signaler à l'utilisateur AVANT toute manip)

Namecheap restreint l'accès API aux comptes qui remplissent **au moins une** des conditions suivantes :
- **20 domaines** ou plus sur le compte
- **50 USD de solde** sur le compte
- **50 USD dépensés** sur les 2 dernières années

Si aucune de ces conditions n'est remplie, le toggle "API Access" n'apparaît pas dans le dashboard et il n'y a **aucun moyen** de débloquer ça à part contacter le support Namecheap.

Avertir l'utilisateur dès le début :

> ⚠️ Namecheap réserve l'API aux comptes ayant au moins **20 domaines**, OU **50 USD de solde**, OU **50 USD dépensés sur 2 ans**. Tu remplis au moins une de ces conditions ?

- Si **non** → passer directement à l'**Étape 4 (mode manuel)**. Pas la peine de faire perdre du temps à l'utilisateur.
- Si **oui** → continuer à l'Étape 1.

## Étape 1 - Vérifier si les credentials Namecheap sont déjà en place

Namecheap demande 3 valeurs (le username y figure 2 fois, c'est normal - l'API accepte la délégation reseller→client) + l'IP whitelistée :

- `NAMECHEAP_USER` (username) + `NAMECHEAP_API_KEY` (clé) → **coffre-fort**, item `NAMECHEAP` (champs `user` / `api_key`)
- `NAMECHEAP_CLIENT_IP` = IP publique de la machine, recalculée à la volée (`curl ifconfig.me`), doit être whitelistée côté Namecheap

S'assurer que le coffre est ouvert (suivre `_ensure-vault`), charger les creds et tester :

```bash
VAULT="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs"
export NAMECHEAP_USER=$(node "$VAULT" get NAMECHEAP user 2>/dev/null)
export NAMECHEAP_API_KEY=$(node "$VAULT" get NAMECHEAP api_key 2>/dev/null)
export NAMECHEAP_CLIENT_IP=$(curl -s ifconfig.me)
if [ -n "$NAMECHEAP_USER" ] && [ -n "$NAMECHEAP_API_KEY" ] && [ -n "$NAMECHEAP_CLIENT_IP" ]; then
  RESP=$(curl -s "https://api.namecheap.com/xml.response?ApiUser=$NAMECHEAP_USER&ApiKey=$NAMECHEAP_API_KEY&UserName=$NAMECHEAP_USER&ClientIp=$NAMECHEAP_CLIENT_IP&Command=namecheap.users.getBalances")
  echo "$RESP" | grep -q 'Status="OK"' && echo "VALID" || echo "INVALID"
fi
```

- **Si `VALID`** → passer à Étape 3.
- **Sinon** → Étape 2.

## Étape 2 - Activer l'API + whitelister l'IP + récupérer la clé

Trouver l'IP publique de la machine en amont (sera nécessaire dans le dashboard) :

```bash
PUBLIC_IP=$(curl -s ifconfig.me)
echo "Ton IP publique : $PUBLIC_IP"
```

Guider l'utilisateur (3 actions sur la même page) :

> Pour activer l'API Namecheap, fais ces 3 actions sur **la même page** :
>
> **A. Ouvre la page API**
> Va sur **https://ap.www.namecheap.com/settings/tools/apiaccess/**
> (ou : dashboard Namecheap → ton avatar → **Profile** → **Tools** → cherche "Namecheap API Access")
>
> **B. Active le toggle**
> Bascule **"API Access"** sur **ON**. Tu vas voir apparaître :
> - **ApiUser** (= ton username Namecheap)
> - **ApiKey** (une longue chaîne hex)
>
> **C. Whitelist ton IP**
> Sur la même page, section **"Whitelisted IPs"** → clique **"Edit"** ou **"Add IP"** → entre **`$PUBLIC_IP`** → valide.
>
> Donne-moi ensuite :
> - Ton **ApiUser** (= username)
> - Ton **ApiKey**

(Le `$PUBLIC_IP` ci-dessus est remplacé par l'IP réelle dans le message.)

Quand l'utilisateur fournit username + ApiKey, les ranger dans le **coffre-fort** (fenêtre à saisie masquée - les valeurs ne passent pas par le chat) :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name NAMECHEAP --service Namecheap --fields "user:text,api_key:secret"
```

Puis les charger dans la session (l'IP publique est recalculée, pas stockée - elle peut changer) :
```bash
export NAMECHEAP_USER=$(node "$VAULT" get NAMECHEAP user)
export NAMECHEAP_API_KEY=$(node "$VAULT" get NAMECHEAP api_key)
export NAMECHEAP_CLIENT_IP=$(curl -s ifconfig.me)
```

Valider en rejouant le test de l'Étape 1.

**Si la validation échoue avec `Status="ERROR"`** : lire le code d'erreur Namecheap (le XML contient `<Error Number="...">...</Error>`) :
- Erreur `1011150` ou similaire → l'IP n'est pas dans la whitelist (ou pas exactement la même - éviter les IPv6, prendre IPv4 strict).
- Erreur `1010102` → clé API invalide.
- Erreur de format → username mal copié.

## Étape 3 - Changer les nameservers

L'API `namecheap.domains.dns.setCustom` attend le domaine **éclaté en SLD + TLD** :

- `monsite.fr` → SLD=`monsite`, TLD=`fr`
- `monsite.co.uk` → SLD=`monsite`, TLD=`co.uk`

Découper proprement avec un mini script Node (gère les TLDs composés simples) :

```bash
SLD=$(node -e "
const d = '<domain>'.toLowerCase();
const parts = d.split('.');
// TLDs composés courants à 2 niveaux
const TWO_LEVEL = new Set(['co.uk','co.nz','com.au','co.za','co.in','com.br','com.mx','co.jp']);
const tail2 = parts.slice(-2).join('.');
const tld = TWO_LEVEL.has(tail2) ? tail2 : parts[parts.length - 1];
const tldParts = tld.split('.').length;
console.log(parts.slice(0, -tldParts).join('.'));
")
TLD=$(node -e "
const d = '<domain>'.toLowerCase();
const parts = d.split('.');
const TWO_LEVEL = new Set(['co.uk','co.nz','com.au','co.za','co.in','com.br','com.mx','co.jp']);
const tail2 = parts.slice(-2).join('.');
console.log(TWO_LEVEL.has(tail2) ? tail2 : parts[parts.length - 1]);
")
echo "SLD=$SLD  TLD=$TLD"
```

Appel API (réponse XML) :

```bash
RESP=$(curl -s \
  --data-urlencode "ApiUser=$NAMECHEAP_USER" \
  --data-urlencode "ApiKey=$NAMECHEAP_API_KEY" \
  --data-urlencode "UserName=$NAMECHEAP_USER" \
  --data-urlencode "ClientIp=$NAMECHEAP_CLIENT_IP" \
  --data-urlencode "Command=namecheap.domains.dns.setCustom" \
  --data-urlencode "SLD=$SLD" \
  --data-urlencode "TLD=$TLD" \
  --data-urlencode "Nameservers=<ns1_cloudflare>,<ns2_cloudflare>" \
  -G "https://api.namecheap.com/xml.response")

# Parse le statut
if echo "$RESP" | grep -q 'Status="OK"'; then
  echo "✅ NS updated"
else
  echo "❌ Erreur Namecheap :"
  echo "$RESP" | grep -oE '<Error Number="[0-9]+">[^<]+</Error>' | head -3
fi
```

Vérification (peut afficher les anciens NS pendant quelques minutes) :

```bash
curl -s \
  --data-urlencode "ApiUser=$NAMECHEAP_USER" \
  --data-urlencode "ApiKey=$NAMECHEAP_API_KEY" \
  --data-urlencode "UserName=$NAMECHEAP_USER" \
  --data-urlencode "ClientIp=$NAMECHEAP_CLIENT_IP" \
  --data-urlencode "Command=namecheap.domains.dns.getList" \
  --data-urlencode "SLD=$SLD" \
  --data-urlencode "TLD=$TLD" \
  -G "https://api.namecheap.com/xml.response" | grep -oE '<Nameserver>[^<]+</Nameserver>'
```

## Étape 4 - Mode manuel (fallback inéligibilité OU refus de la procédure API)

> Va sur **https://ap.www.namecheap.com/Domains/DomainControlPanel/<domain>** → onglet **"Domain"** → section **"Nameservers"** → choisis **"Custom DNS"** → entre :
> - `<ns1_cloudflare>`
> - `<ns2_cloudflare>`
>
> Clique le ✓ vert pour valider. Dis-moi quand c'est fait.

## Retour à add-domain

> ✅ Nameservers du domaine `<domain>` pointés vers Cloudflare. Propagation : 5-30 min.
