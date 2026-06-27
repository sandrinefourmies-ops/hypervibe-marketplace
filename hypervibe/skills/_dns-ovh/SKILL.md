<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: _dns-ovh
description: Internal - change an OVH-registered domain's nameservers to point to Cloudflare. Uses OVH's REST API v1 directly with signed headers (no CLI install). Triggered by /add-domain when the registrar is OVH.
user-invocable: false
allowed-tools: Read Edit Write Bash
---

# _dns-ovh - Pointer un domaine OVH vers Cloudflare

Tu reçois en input : `<domain>`, `<ns1_cloudflare>`, `<ns2_cloudflare>`. Ton job : changer les nameservers du domaine chez OVH pour qu'ils pointent vers `<ns1_cloudflare>` et `<ns2_cloudflare>`. Tu reviens ensuite à `/add-domain`.

Pas d'installation de CLI nécessaire - on appelle directement l'API REST OVH v1 avec des headers signés (sha1).

## Étape 1 - Vérifier si les credentials OVH sont déjà en place

OVH demande 3 valeurs (modèle d'auth historique, toujours en vigueur), rangées dans le **coffre-fort** (item `OVH`, champs `app_key` / `app_secret` / `consumer_key`).

S'assurer que le coffre est ouvert (suivre `_ensure-vault`), puis les charger et tester :

```bash
VAULT="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs"
export OVH_APP_KEY=$(node "$VAULT" get OVH app_key 2>/dev/null)
export OVH_APP_SECRET=$(node "$VAULT" get OVH app_secret 2>/dev/null)
export OVH_CONSUMER_KEY=$(node "$VAULT" get OVH consumer_key 2>/dev/null)
if [ -n "$OVH_APP_KEY" ] && [ -n "$OVH_APP_SECRET" ] && [ -n "$OVH_CONSUMER_KEY" ]; then
  TS=$(curl -s https://eu.api.ovh.com/1.0/auth/time)
  METHOD="GET"
  URL="https://eu.api.ovh.com/1.0/me"
  SIG_INPUT="${OVH_APP_SECRET}+${OVH_CONSUMER_KEY}+${METHOD}+${URL}++${TS}"
  SIG="\$1\$$(printf '%s' "$SIG_INPUT" | sha1sum | cut -d' ' -f1)"
  curl -s -o /dev/null -w "%{http_code}" \
    -H "X-Ovh-Application: $OVH_APP_KEY" \
    -H "X-Ovh-Consumer: $OVH_CONSUMER_KEY" \
    -H "X-Ovh-Timestamp: $TS" \
    -H "X-Ovh-Signature: $SIG" \
    "$URL"
fi
```

- **Si retourne `200`** → passer à Étape 3.
- **Sinon** → Étape 2.

## Étape 2 - Générer les 3 credentials en une seule fois

Le formulaire `createToken` d'OVH renvoie les 3 valeurs (AK, AS, CK) en un seul shot - pas besoin de créer une "Application" séparément. C'est le flow recommandé par OVH pour les scripts/automations.

Guider l'utilisateur :

> J'ai besoin de credentials API OVH pour modifier les nameservers de ton domaine. OVH génère 3 clés en même temps via une seule page web :
>
> 1. Va sur **https://api.ovh.com/createToken/?GET=/me&GET=/domain&GET=/domain/*&PUT=/domain/*&POST=/domain/***
>    (les paramètres `GET/PUT/POST` pré-remplissent les permissions nécessaires : lire le compte + lire/modifier les domaines)
> 2. Connecte-toi avec ton compte OVH (Account ID + mot de passe)
> 3. **Account ID** : ton identifiant client OVH (ex : `aa12345-ovh`)
> 4. **Password** : ton mot de passe OVH habituel
> 5. **Validity** : choisis **"Unlimited"** (pour ne pas avoir à renouveler dans 24h)
> 6. Clique **"Create keys"**
> 7. La page suivante affiche 3 valeurs **une seule fois** :
>    - **Application Key**
>    - **Application Secret**
>    - **Consumer Key**
> 8. Copie-les et donne-les moi (les 3 ensemble).

Quand l'utilisateur a généré ses 3 clés, les ranger dans le **coffre-fort** (fenêtre à saisie masquée - les valeurs ne passent pas par le chat) :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name OVH --service OVH --fields "app_key:text,app_secret:secret,consumer_key:secret"
```

Puis les charger dans la session courante pour continuer immédiatement :
```bash
export OVH_APP_KEY=$(node "$VAULT" get OVH app_key)
export OVH_APP_SECRET=$(node "$VAULT" get OVH app_secret)
export OVH_CONSUMER_KEY=$(node "$VAULT" get OVH consumer_key)
```

Valider en re-jouant le test de l'Étape 1. Si toujours en échec, vérifier que l'utilisateur a coché **toutes** les permissions du formulaire (le lien fourni les coche par défaut, mais OVH peut afficher un écran de validation supplémentaire).

## Étape 3 - Changer les nameservers (2 appels API)

L'API OVH demande **2 étapes** pour changer les NS (vérifié dans le code de DNSControl, 2026-05) :

1. **Basculer le domaine en mode "external"** (par défaut OVH est en "hosted" et bloque les modifs de NS)
2. **Pousser la nouvelle liste de NS**

### Helper de signature OVH (à coller dans la session bash)

```bash
ovh_signed_call() {
  # Usage: ovh_signed_call METHOD PATH [BODY]
  local method="$1" path="$2" body="${3:-}"
  local url="https://eu.api.ovh.com/1.0${path}"
  local ts
  ts=$(curl -s https://eu.api.ovh.com/1.0/auth/time)
  local sig_input="${OVH_APP_SECRET}+${OVH_CONSUMER_KEY}+${method}+${url}+${body}+${ts}"
  local sig="\$1\$$(printf '%s' "$sig_input" | sha1sum | cut -d' ' -f1)"
  curl -s -X "$method" \
    -H "X-Ovh-Application: $OVH_APP_KEY" \
    -H "X-Ovh-Consumer: $OVH_CONSUMER_KEY" \
    -H "X-Ovh-Timestamp: $ts" \
    -H "X-Ovh-Signature: $sig" \
    -H "Content-Type: application/json" \
    ${body:+-d "$body"} \
    -w "\nHTTP:%{http_code}\n" \
    "$url"
}
```

### 3.a - Passer le domaine en mode "external"

```bash
ovh_signed_call PUT "/domain/<domain>" '{"nameServerType":"external"}'
```

Réponse attendue : `HTTP:200` (corps vide).

### 3.b - Pousser la nouvelle liste de NS

```bash
ovh_signed_call POST "/domain/<domain>/nameServers/update" \
  '{"nameServers":[{"host":"<ns1_cloudflare>"},{"host":"<ns2_cloudflare>"}]}'
```

Réponse attendue : `HTTP:200` avec un objet `Task` JSON. Le `status` peut être `todo` (file d'attente) - c'est normal, OVH traite la modif en asynchrone (quelques minutes).

### 3.c - Vérification (optionnelle, peut afficher les anciens NS pendant 5-30 min)

```bash
ovh_signed_call GET "/domain/<domain>/nameServer"
# Puis pour chaque ID :
ovh_signed_call GET "/domain/<domain>/nameServer/<id>"
```

Ne pas bloquer sur cette vérif - la propagation interne OVH prend du temps. La propagation DNS publique (5-30 min) est de toute façon plus longue.

## Étape 4 - Mode manuel (UNIQUEMENT si l'utilisateur le demande explicitement)

Si l'utilisateur refuse de générer des credentials API :

> Va sur **https://www.ovh.com/manager/** → **Web Cloud** → **Noms de domaine** → ton domaine → onglet **Serveurs DNS** → **Modifier les serveurs DNS** → choisis **"Personnalisé"**
>
> Remplace par :
> - `<ns1_cloudflare>`
> - `<ns2_cloudflare>`
>
> Confirme. Dis-moi quand c'est fait.

## Retour à add-domain

> ✅ Nameservers du domaine `<domain>` pointés vers Cloudflare. Propagation : 5-30 min (parfois jusqu'à 24h chez OVH selon le TLD).
