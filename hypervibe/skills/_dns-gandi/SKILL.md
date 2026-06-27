<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _dns-gandi
description: Internal - change a Gandi-registered domain's nameservers to point to Cloudflare. Uses Gandi's REST API v5 directly with a Personal Access Token (no CLI install). Triggered by /add-domain when the registrar is Gandi.
user-invocable: false
allowed-tools: Read Edit Write Bash
---

# _dns-gandi - Pointer un domaine Gandi vers Cloudflare

Tu reçois en input : `<domain>`, `<ns1_cloudflare>`, `<ns2_cloudflare>`. Ton job : changer les nameservers du domaine chez Gandi pour qu'ils pointent vers `<ns1_cloudflare>` et `<ns2_cloudflare>`. Tu reviens ensuite à `/add-domain`.

Gandi n'a pas de CLI officielle qui gère le changement de nameservers - on appelle directement leur **REST API v5** en `curl`. Auth via Personal Access Token (PAT) Bearer.

## Étape 1 - Vérifier que le PAT Gandi est dispo

Le PAT vit dans le **coffre-fort** (item `GANDI`, champ `api_token`). S'assurer d'abord que le coffre est ouvert (suivre `_ensure-vault`), puis le charger et tester :

```bash
VAULT="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs"
export GANDI_API_TOKEN=$(node "$VAULT" get GANDI api_token 2>/dev/null)
[ -n "$GANDI_API_TOKEN" ] && curl -s -o /dev/null -w "%{http_code}" \
  -H "Authorization: Bearer $GANDI_API_TOKEN" \
  https://api.gandi.net/v5/organization/user-info
```

- **Si le token existe ET la requête retourne `200`** → passer à Étape 3.
- **Sinon** → Étape 2.

## Étape 2 - Demander la création d'un PAT Gandi

Guider l'utilisateur (les anciennes "API Keys" du compte sont dépréciées par Gandi - n'utiliser que les PAT) :

> J'ai besoin d'un **Personal Access Token Gandi** pour gérer ton domaine en API. Voici comment me le créer en ~1 min :
>
> 1. Va sur **https://admin.gandi.net/organizations/account/pat**
> 2. Clique **"Create a token"** (ou *"Créer un jeton"* en français)
> 3. **Sélectionne l'organisation** qui possède le domaine
> 4. **Nom** : `Claude Code`
> 5. **Expiration** : 1 an (ou plus selon ta politique)
> 6. **Scope** : sélectionne le **domaine concerné** (`<domain>`) plutôt que "All resources" - principe du moindre privilège
> 7. **Permissions** : coche au minimum
>    - **Manage domain technical configurations** (indispensable pour changer les NS)
>    - **See and renew domain names** (lecture)
> 8. Clique **"Create"** → copie le token (affiché une seule fois)
> 9. Colle-le ici, je l'enregistre proprement.

Quand l'utilisateur a créé son PAT, le ranger **directement dans le coffre-fort** (saisie masquée en fenêtre - la valeur ne passe jamais par le chat) :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name GANDI --service Gandi --fields api_token:secret
```

Puis le charger dans la session et le valider sans le logguer :

```bash
export GANDI_API_TOKEN=$(node "$VAULT" get GANDI api_token)
HTTP=$(curl -s -o /dev/null -w "%{http_code}" \
  -H "Authorization: Bearer $GANDI_API_TOKEN" \
  https://api.gandi.net/v5/organization/user-info)
[ "$HTTP" = "200" ] && echo "VALID" || echo "INVALID (HTTP $HTTP)"
```

- Si **VALID** → passer à l'Étape 3.
- Si **INVALID** → token mal copié ou scopes/permissions manquants : refaire l'ajout (`launch.mjs add` réécrit l'item) après re-vérification du checklist ci-dessus.

## Étape 3 - Changer les nameservers

Endpoint officiel (vérifié 2026-05-28 via la lib Go `go-gandi`, utilisée par DNSControl et le provider Terraform Gandi) :

```
PUT https://api.gandi.net/v5/domain/domains/<domain>/nameservers
Authorization: Bearer <token>
Content-Type: application/json

{ "nameservers": ["<ns1>", "<ns2>"] }
```

Commande exacte :

```bash
curl -s -X PUT \
  -H "Authorization: Bearer $GANDI_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"nameservers\":[\"<ns1_cloudflare>\",\"<ns2_cloudflare>\"]}" \
  -w "\nHTTP:%{http_code}\n" \
  "https://api.gandi.net/v5/domain/domains/<domain>/nameservers"
```

**Codes de retour attendus** :
- `202` ou `204` → succès (Gandi traite en asynchrone)
- `401` → token invalide ou expiré → renvoyer à l'Étape 2
- `403` → permissions du PAT insuffisantes (manque "Manage domain technical configurations") → renvoyer à l'Étape 2 pour régénérer
- `404` → le domaine n'est pas dans le compte/organisation du PAT
- `400` → format de payload incorrect (vérifier que ce sont bien des FQDN)

Vérifier le succès :

```bash
curl -s -H "Authorization: Bearer $GANDI_API_TOKEN" \
  "https://api.gandi.net/v5/domain/domains/<domain>" \
  | node -e "const d = JSON.parse(require('fs').readFileSync(0, 'utf8')); console.log(d.nameservers || d);"
```

Note : Gandi peut mettre quelques minutes avant que `nameservers` reflète la nouvelle liste dans le GET (propagation interne entre leur API et leur registry). Ne pas s'inquiéter si la vérification immédiate montre encore les anciens NS - la propagation DNS publique (5-30 min) est de toute façon plus longue.

## Étape 4 - Mode manuel (UNIQUEMENT si l'utilisateur le demande explicitement)

Si l'utilisateur refuse de créer un PAT :

> Va sur **https://admin.gandi.net/** → onglet **"Domain"** dans le menu de gauche → ton domaine → onglet **"Nameservers"** → **"Change"** → choisis **"External"** → entre :
> - `<ns1_cloudflare>`
> - `<ns2_cloudflare>`
>
> Clique **"Save"**. Dis-moi quand c'est fait.

Sinon, **toujours privilégier l'API** : le PAT resservira pour d'autres domaines Gandi et pour des modifs futures (DNS records, transfert, renouvellement).

## Retour à add-domain

Une fois les NS changés (auto ou manuel), confirmer à l'appelant :
> ✅ Nameservers du domaine `<domain>` pointés vers Cloudflare. Propagation : 5-30 min (Gandi peut prendre jusqu'à 1-2 h selon le TLD).
