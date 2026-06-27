<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: new-email-address
description: Créer une nouvelle adresse de réception sur un domaine déjà connecté via /add-domain. Utilise Cloudflare Email Routing pour rediriger les messages (ex: support@mondomaine.fr) vers une boîte mail existante (Gmail, Outlook…). Peut recevoir une adresse de destination en argument (cas typique : appelé depuis /add-domain). L'utilisateur doit cliquer sur le lien de vérification envoyé par Cloudflare la première fois qu'une adresse de destination est utilisée.
---

# New Email Address - Créer une adresse de réception

Tu ajoutes une adresse email de réception (par exemple `support@mondomaine.fr`) sur un domaine déjà connecté à Cloudflare via `/add-domain`. Cloudflare Email Routing redirige les messages vers une boîte mail existante (Gmail, Outlook, etc.) - pas de création de vraie boîte, juste du forward transparent.

Tu parles en français et tu expliques chaque étape simplement.

**Argument optionnel** : tu peux recevoir une adresse de destination en argument (ex: `vous@exemple.com`), typiquement quand la skill est appelée depuis `/add-domain` qui vient de configurer le premier alias. Dans ce cas, tu ne redemandes pas la destination.

---

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---

## Étape 1 - Préflight

Invoquer la skill interne `_detect-project-root` pour récupérer `PROJECT_NAME`, `WEB_DIR`. Pas besoin de checker `IS_NEXTJS` - cette skill peut tourner indépendamment du framework (elle ne touche pas au code, uniquement à Cloudflare).

Vérifier que le token Cloudflare est présent et valide :

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" cloudflare)
cf_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).cloudflare.ok)")
```

**Si `cf_ok = false`** → router vers `/start` :

> J'ai besoin de ton compte Cloudflare connecté à ton ordi pour gérer les adresses email. Ce n'est pas encore fait.
>
> Lance **`/start`** - ça crée un token API Cloudflare en 2 minutes guidées. Puis tu relances `/new-email-address` et je reprends ici.

---

## Étape 2 - Identifier le domaine

Chercher dans `<WEB_DIR>/CLAUDE.md` (et à la racine du projet) la section "Domaine personnalisé" qui contient `Le domaine de production est \`<domain>\``. Stocker dans `<domain>`.

**Si non trouvé** :

> Sur quel domaine veux-tu ajouter une nouvelle adresse email ? (ex: `mondomaine.fr`)

Attendre la réponse.

---

## Étape 3 - Vérifier la zone Cloudflare

```bash
ZONE_RESPONSE=$(curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/zones?name=<domain>")
ZONE_ID=$(echo "$ZONE_RESPONSE" | node -e "const d = JSON.parse(require('fs').readFileSync(0, 'utf8')); console.log(d.result?.[0]?.id || '');")
ACCOUNT_ID=$(echo "$ZONE_RESPONSE" | node -e "const d = JSON.parse(require('fs').readFileSync(0, 'utf8')); console.log(d.result?.[0]?.account?.id || '');")
```

**Si `ZONE_ID` est vide** → erreur claire :

> Je ne trouve pas `<domain>` dans ton compte Cloudflare. Il faut d'abord le connecter avec `/add-domain` (qui bascule les nameservers chez ton registrar et crée la zone Cloudflare). Une fois ça fait, relance `/new-email-address`.

Abandonner.

---

## Étape 4 - S'assurer qu'Email Routing est activé

L'activation est idempotente côté Cloudflare : appeler l'endpoint même s'il est déjà actif ne casse rien, mais renvoie un statut différent. On capture et on continue.

```bash
curl -s -X POST -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/email/routing/enable" > /dev/null
```

Si c'est la première activation, Cloudflare pose automatiquement les records MX + SPF. Rien à faire côté DNS.

---

## Étape 5 - Demander le préfixe de l'alias

> Quelle adresse veux-tu créer ? Donne juste le **préfixe** (la partie avant le `@`), je complète avec `@<domain>`.
>
> Exemples : `support`, `hello`, `info`, `contact`, `bonjour`, `moi`

Attendre la réponse, stocker dans `<prefix>`. Valider basiquement (lettres, chiffres, tirets, underscore, point - pas d'espace ni de caractère spécial).

**Cas particulier : capture-all.** Si l'user répond `*` ou "toutes", basculer sur la règle catch-all (`matchers: [{type: "all"}]`) au lieu d'un matcher literal. Ça redirige `n'importe.quoi@<domain>` vers la destination. À proposer si l'user mentionne "tous les emails" ou "catch-all".

---

## Étape 6 - Déterminer l'adresse de destination

### 6.a - Si un argument a été passé (appel depuis /add-domain)

Utiliser directement l'argument comme `<dest>` et passer à l'Étape 7.

### 6.b - Sinon : lister les destinations déjà vérifiées

```bash
DESTS=$(curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/email/routing/addresses")
VERIFIED_LIST=$(echo "$DESTS" | node -e "
const d = JSON.parse(require('fs').readFileSync(0, 'utf8'));
const verified = (d.result || []).filter(a => a.verified).map(a => a.email);
console.log(verified.join('\n'));
")
```

- **Aucune destination vérifiée** → demander :
  > Vers quelle boîte mail veux-tu rediriger `<prefix>@<domain>` ? (ex: `tonemail@gmail.com`)

- **Une seule destination vérifiée** → proposer :
  > Je vois que tu as déjà `<email>` configurée comme destination. Je redirige `<prefix>@<domain>` vers celle-ci ?
  >
  > (ou donne-moi une autre adresse si tu préfères)

- **Plusieurs destinations vérifiées** → menu :
  > Tu as déjà plusieurs destinations configurées. Vers laquelle rediriger `<prefix>@<domain>` ?
  >
  > 1. `<email1>`
  > 2. `<email2>`
  > …
  > N. Une nouvelle adresse

Stocker dans `<dest>`.

---

## Étape 7 - S'assurer que la destination est vérifiée

Re-checker dans `$DESTS` si `<dest>` est présente ET `verified` n'est pas null.

**Si déjà vérifiée** → passer à l'Étape 8.

**Sinon (nouvelle destination ou destination non vérifiée)** :

```bash
curl -s -X POST -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"<dest>\"}" \
  "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/email/routing/addresses"
```

Puis :

> 📬 Cloudflare vient d'envoyer un email de vérification à `<dest>`. Va cliquer sur le lien dans cet email (pense à vérifier les spams), puis dis-moi "c'est fait" pour que je continue.

**Attendre la confirmation explicite de l'user.** Ne pas procéder tant qu'il n'a pas confirmé (sinon la création de la règle peut échouer ou la règle peut être inactive).

---

## Étape 8 - Créer la règle de redirection

### Règle literal (préfixe précis)

```bash
curl -s -X POST -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"enabled\":true,\"name\":\"Route <prefix> to <dest>\",\"matchers\":[{\"type\":\"literal\",\"field\":\"to\",\"value\":\"<prefix>@<domain>\"}],\"actions\":[{\"type\":\"forward\",\"value\":[\"<dest>\"]}]}" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/email/routing/rules"
```

### Règle catch-all (si l'user a demandé `*`)

```bash
curl -s -X POST -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"enabled\":true,\"name\":\"Catch-all to <dest>\",\"matchers\":[{\"type\":\"all\"}],\"actions\":[{\"type\":\"forward\",\"value\":[\"<dest>\"]}]}" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/email/routing/rules"
```

Parser la réponse pour confirmer que le record a été créé (`result.id` présent).

---

## Étape 9 - Confirmer + tester

> ✅ **Adresse créée !** Les emails envoyés à **`<prefix>@<domain>`** seront redirigés vers **`<dest>`**.
>
> **Teste dès maintenant :** envoie un email (depuis une autre adresse que `<dest>`) vers `<prefix>@<domain>`. Tu devrais le recevoir dans la boîte `<dest>` en quelques secondes.
>
> **Si rien n'arrive après quelques minutes** : vérifie tes spams, et va jeter un œil dans ton dashboard Cloudflare → **Email** → **Email Routing** → **Routing rules** pour voir si la règle est bien `Enabled`.

**Si l'user veut ajouter une autre adresse dans la foulée**, proposer :

> Tu veux créer une autre adresse sur `<domain>` ? Dis-moi juste le préfixe et je recommence (je garde `<dest>` comme destination par défaut).

Si oui → reboucler sur l'Étape 5 (on saute les étapes 1-4 qui sont déjà OK).
