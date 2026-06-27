<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-domain
description: Guide the user to connect a custom domain to their Vercel-deployed app. Architecture cible : <Registrar> → Cloudflare (DNS + Email Routing) → Vercel (hosting). Supports Hostinger, Cloudflare, OVH, Namecheap, Gandi, Porkbun, Infomaniak, IONOS, Squarespace (ex-Google Domains), and GoDaddy. Branches to a `_dns-<provider>` sub-skill for the nameserver change. Optionally configures Resend for sending.
---

# Add Domain - Connecter un nom de domaine

Tu guides l'utilisateur pour connecter un nom de domaine à son app Vercel. L'architecture cible : **<Registrar> → Cloudflare (DNS + Email Routing) → Vercel (hébergement)**.

Cloudflare est nécessaire pour le **Email Routing** (recevoir des emails sur `contact@mondomaine.fr` redirigés vers une vraie boîte mail) ET pour bénéficier de leur DNS rapide + protection DDoS gratuite.

Tu parles en français et tu expliques chaque étape simplement.

---

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---

## Étape 0 - Coffre-fort ouvert

Cette skill (et les `_dns-*` qu'elle appelle) lit le token Cloudflare + le token registrar du coffre-fort → d'abord, s'assurer qu'il est déverrouillé (suivre **`_ensure-vault`**) : `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" status` → si `locked`/`expired`, lancer `launch.mjs unlock` ; si le coffre n'existe pas, déléguer à `_add-keyring`.

---

## Étape 1 - Vérifier les prérequis

Invoquer la skill interne `_detect-project-root` pour récupérer `PROJECT_NAME`, `WEB_DIR`, `IS_NEXTJS`. Abandonner si `IS_NEXTJS=no`.

Vérifier que le projet est bien déployé sur Vercel :
```bash
vercel ls 2>/dev/null | head -5
```

Si le projet n'est pas encore déployé, dire à l'utilisateur de d'abord déployer (dis « déploie » ; ou `/bootstrap` si l'app n'existe pas encore).

---

## Étape 2 - Domaine : déjà acheté ou non ?

> Tu as déjà un nom de domaine, ou tu dois en acheter un ?

### Si achat nécessaire

> Je te recommande **Hostinger** (UI/support/billing en français, .fr pris en charge, et c'est le registrar qu'on automatise le mieux dans ce plugin).
>
> 1. Va sur **https://www.hostinger.fr/achat-nom-de-domaine**
> 2. Cherche le domaine que tu veux (ex: `monprojet.fr`)
> 3. Ajoute au panier et finalise l'achat
>
> `.fr` : ~6-10 €/an - `.com` : ~10-15 €/an
>
> Dis-moi quand c'est fait + le nom de domaine exact.

→ Quand l'achat est confirmé, le registrar est **Hostinger**. Passer à Étape 4 avec `registrar=hostinger`.

### Si domaine existant

Demander :
> Quel est le nom de domaine exact ?

Puis Étape 3.

---

## Étape 3 - Identifier le registrar

> Chez quel registrar est enregistré ce domaine ?
>
> - **Hostinger** (FR-friendly, MCP officiel)
> - **Cloudflare** (registrar + DNS dans la même boîte)
> - **OVH** (FR, API directe - 3 clés à générer en une seule page)
> - **Namecheap** (API directe - réservée aux comptes 20+ domaines OU 50 USD de solde/dépenses)
> - **Gandi** (FR, API simple avec un Personal Access Token)
> - **Porkbun** (US, API gratuite et propre - favori des indie hackers)
> - **Infomaniak** (Suisse - manuel pour les NS, mais API propre pour automatiser d'autres trucs après)
> - **IONOS** (ex-1&1, EU - manuel pour les NS, API IONOS dispo pour DNS records)
> - **Squarespace** (ex-Google Domains - manuel uniquement, l'API Google a été tuée en 2024)
> - **GoDaddy** (manuel uniquement - leur API ne permet pas d'automation pour ça)
> - **Autre** (OnlyDomains, NameSilo, Name.com, etc. - manuel guidé)

Stocker la réponse dans `<registrar>`. Passer à Étape 4.

---

## Étape 4 - Préflight Cloudflare

Cloudflare est notre **DNS provider** dans tous les cas (sauf si registrar=Cloudflare où c'est déjà couvert par défaut).

**Architecture Cloudflare dans hypervibe** : toutes les opérations DNS passent par l'API REST Cloudflare via `curl` + le token `CLOUDFLARE_API_TOKEN`. Pas de `flarectl`, pas de MCP.

### 4.a - Préflight via `_check-deps cloudflare`

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" cloudflare)
cf_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).cloudflare.ok)")
```

**Si `cf_ok = true`** (token CF présent ET valide contre l'API) → passer à Étape 5. Rien à configurer.

**Si `cf_ok = false`** → router vers `/start` pour que l'user crée son token Cloudflare :

> Le DNS sera géré par Cloudflare (gratuit, rapide, et indispensable pour l'Email Routing). J'ai besoin de ton compte Cloudflare connecté à ton ordi. Ce n'est pas encore fait.
>
> Lance **`/start`** - ça crée un token API Cloudflare en 2 minutes guidées, qui servira pour toutes les opérations Cloudflare du plugin (DNS, Workers, R2). Puis tu relances `/add-domain` et je reprends ici.

### 4.b - Après configuration, re-vérifier

Une fois que l'user a lancé `/start`, re-invoke `_check-deps cloudflare` pour confirmer. Ne continuer à l'Étape 5 que si `cf_ok = true`.

---

## Étape 5 - Ajouter le domaine dans Cloudflare + récupérer les nameservers

### 5.a - Vérifier si la zone existe déjà

```bash
ZONE_RESPONSE=$(curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/zones?name=<domain>")
ZONE_ID=$(echo "$ZONE_RESPONSE" | node -e "const d = JSON.parse(require('fs').readFileSync(0, 'utf8')); console.log(d.result?.[0]?.id || '');")
```

### 5.b - Si la zone n'existe pas, la créer

Récupérer l'`account_id` puis POST la zone :

```bash
ACCOUNT_ID=$(curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/accounts" \
  | node -e "const d = JSON.parse(require('fs').readFileSync(0, 'utf8')); console.log(d.result?.[0]?.id || '');")

CREATE_RESPONSE=$(curl -s -X POST -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"<domain>\",\"account\":{\"id\":\"$ACCOUNT_ID\"},\"type\":\"full\"}" \
  "https://api.cloudflare.com/client/v4/zones")

ZONE_ID=$(echo "$CREATE_RESPONSE" | node -e "const d = JSON.parse(require('fs').readFileSync(0, 'utf8')); console.log(d.result?.id || '');")
```

### 5.c - Récupérer les nameservers assignés

```bash
NS_INFO=$(curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE_ID")
NS1=$(echo "$NS_INFO" | node -e "const d = JSON.parse(require('fs').readFileSync(0, 'utf8')); console.log(d.result?.name_servers?.[0] || '');")
NS2=$(echo "$NS_INFO" | node -e "const d = JSON.parse(require('fs').readFileSync(0, 'utf8')); console.log(d.result?.name_servers?.[1] || '');")
```

Stocker `ZONE_ID`, `NS1`, `NS2` pour la suite.

**Cas particulier** : si `<registrar> == cloudflare` ET la zone est gérée par Cloudflare nativement (Cloudflare Registrar) → pas besoin de changer les NS, **skip Étape 6** et passer à Étape 7.

---

## Étape 6 - Changer les nameservers chez le registrar (sub-skill)

Brancher sur la sub-skill correspondant au registrar :

| `<registrar>` | Sub-skill |
|---|---|
| `hostinger` | `_dns-hostinger` |
| `cloudflare` | `_dns-cloudflare` (skippé en pratique, voir Étape 5) |
| `ovh` | `_dns-ovh` |
| `namecheap` | `_dns-namecheap` |
| `gandi` | `_dns-gandi` |
| `porkbun` | `_dns-porkbun` |
| `infomaniak` | `_dns-infomaniak-manual` |
| `ionos` | `_dns-ionos-manual` |
| `squarespace` | `_dns-squarespace-manual` |
| `godaddy` | `_dns-godaddy-manual` |
| `autre` | guider manuellement (voir bas de cette section) |

Lire et exécuter le SKILL.md de la sub-skill, en lui passant : `<domain>`, `$NS1`, `$NS2`. La sub-skill détecte si le MCP/CLI du registrar est connecté → si oui, pousse les NS direct ; si non, guide l'install + l'auth + pousse. **Toujours privilégier l'auto-install** d'un MCP/CLI plutôt que le mode manuel : ça resservira pour d'autres projets et pour des modifs futures.

### Mode manuel (registrar `autre` ou refus explicite de l'auto-install)

> Va sur le panel de ton registrar → trouve la section **"Nameservers"** ou **"DNS"** de ton domaine → choisis **"Custom nameservers"** → remplace par :
> - `$NS1`
> - `$NS2`
>
> Sauvegarde. Dis-moi quand c'est fait.

Attendre confirmation.

---

## Étape 7 - Configurer les records DNS dans Cloudflare (curl)

Utiliser l'API REST Cloudflare via curl - `ZONE_ID` a été stocké à l'Étape 5.

### 7.a - Supprimer les anciens records A et CNAME pour `@` et `www` (s'ils existent)

```bash
# Lister tous les records de la zone
RECORDS=$(curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/dns_records?per_page=100")

# Extraire les IDs des records à supprimer (A sur @ et CNAME sur www.<domain>)
echo "$RECORDS" | node -e "
const d = JSON.parse(require('fs').readFileSync(0, 'utf8'));
const domain = '<domain>';
const toDelete = d.result.filter(r =>
  (r.type === 'A' && (r.name === domain)) ||
  (r.type === 'CNAME' && (r.name === 'www.' + domain))
);
for (const r of toDelete) console.log(r.id);
" | while read RID; do
  curl -s -X DELETE -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/dns_records/$RID"
done
```

### 7.b - Ajouter les records Vercel

```bash
# A record: @ → 76.76.21.21 (apex, proxy off)
curl -s -X POST -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"type\":\"A\",\"name\":\"<domain>\",\"content\":\"76.76.21.21\",\"ttl\":3600,\"proxied\":false}" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/dns_records"

# CNAME record: www → cname.vercel-dns.com (proxy off)
curl -s -X POST -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"type\":\"CNAME\",\"name\":\"www\",\"content\":\"cname.vercel-dns.com\",\"ttl\":3600,\"proxied\":false}" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/dns_records"
```

**⚠️ `\"proxied\":false` est obligatoire** - Vercel gère son propre certificat HTTPS et le routing. Le proxy Cloudflare interfère.

### 7.c - Vérifier que les records sont en place

```bash
curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/dns_records?type=A&name=<domain>"
curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/dns_records?type=CNAME&name=www.<domain>"
```

> ✅ DNS configuré ! Les records pointent vers Vercel.

---

## Étape 8 - Configurer Vercel et mettre à jour le projet

### 1. Ajouter le domaine dans Vercel

```bash
vercel domains add <domain>
```

Si ça ne fonctionne pas via la CLI :
> Va sur https://vercel.com → ton projet → Settings → Domains → Add Domain

### 2. Mettre à jour les variables d'environnement

Invoquer `_push-env-vars` avec :
- `NEXT_PUBLIC_APP_URL=https://<domain>`

Le helper met à jour `.env` local ET Vercel (production/preview/development) en une seule opération, de façon idempotente.

### 3. Éliminer les URLs vercel.app du code

**Cette étape est critique pour le SEO.** Si des URLs `*.vercel.app` restent dans le code (sitemaps, metadata, JSON-LD, Open Graph), Google indexe les mauvaises URLs et le référencement est dilué.

1. **Chercher** toutes les occurrences de `*.vercel.app` dans le code source :
   ```bash
   grep -r "vercel\.app" <WEB_DIR>/src/ --include="*.ts" --include="*.tsx" -l
   ```

2. **Remplacer** chaque occurrence par soit :
   - `process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"` (pour du code runtime)
   - `https://<domain>` (pour du contenu statique comme les pages légales)

3. **Fichiers à vérifier en priorité** :
   - `<WEB_DIR>/src/app/sitemap.ts` - le `baseUrl` doit utiliser `process.env.NEXT_PUBLIC_APP_URL`
   - `<WEB_DIR>/src/app/layout.tsx` ou `<WEB_DIR>/src/app/[locale]/layout.tsx` - `metadataBase`, JSON-LD, Open Graph URLs
   - `<WEB_DIR>/src/app/robots.ts` - l'URL du sitemap
   - Pages légales (mentions légales, confidentialité)

4. **Vérifier qu'aucune occurrence ne subsiste** :
   ```bash
   grep -r "vercel\.app" <WEB_DIR>/src/ --include="*.ts" --include="*.tsx"
   ```
   Si le grep retourne des résultats, corriger jusqu'à ce qu'il soit vide.

### 4. Mettre à jour CLAUDE.md

Invoquer `_update-claude-md` avec :
- `custom`:
  - heading: `## Domaine personnalisé`
  - body:
    ```
    Le domaine de production est `<domain>`.
    Architecture : <Registrar> (registrar) → Cloudflare (DNS) → Vercel (hébergement).
    Certificat HTTPS géré automatiquement par Vercel.
    ```

### 5. Vérifier

```bash
vercel domains inspect <domain>
```

Si ça ne marche pas encore :
> La propagation DNS peut prendre 5 à 30 minutes (rarement plus, parfois jusqu'à 24h). Réessaie dans quelques minutes.

⚠️ L'audit des intégrations qui dépendaient de l'ancien domaine (OAuth, Stripe webhook, Analytics, etc.) est fait à l'**Étape 11**, après les options Email Routing / Resend - ne pas le faire ici sinon on demande à l'user de mettre à jour Resend deux fois.

---

## Étape 9 - Email Routing Cloudflare (optionnel)

Proposer :

> Tu veux configurer la réception d'emails sur ton domaine (par exemple `contact@<domain>` redirigé vers ta vraie boîte mail Gmail, Outlook, etc.) ?
>
> **Je configure ça ?**

Si **non** → passer à l'Étape 10.

Si **oui** → demander l'adresse de destination :

> Vers quelle adresse email veux-tu rediriger les messages ?

Puis **déléguer à la skill `/new-email-address`** : lire et exécuter `new-email-address/SKILL.md` en lui passant l'adresse de destination en argument. La skill s'occupe d'activer Email Routing sur la zone (idempotent), de demander à l'user le préfixe voulu (`contact`, `hello`, `support`…), d'ajouter l'adresse de destination à Cloudflare, de gérer la vérification email, et de créer la règle de redirection.

**Cas où déléguer échoue** : si `ZONE_ID` ou `ACCOUNT_ID` n'est pas disponible en contexte au moment de la délégation, la sub-skill les re-récupère via son Étape 3 à partir de `<domain>`. Aucune variable à propager explicitement en dehors de l'adresse de destination.

---

## Étape 10 - Proposition Resend (optionnelle)

Vérifier silencieusement si Resend est configuré : chercher `RESEND_API_KEY` dans le `.env` ou `resend` dans les dépendances.

**Si Resend est configuré**, proposer :

> Maintenant que tu as ton propre domaine, je peux configurer Resend pour que tes emails **sortants** partent de `contact@<domain>` au lieu de `onboarding@resend.dev`. C'est plus professionnel et ça améliore la délivrabilité.
>
> **Je configure ça ?**

Si oui → lire et exécuter la skill `_dns-resend/SKILL.md`
Si non → passer

**Si Resend n'est pas configuré**, ne rien proposer.

---

## Étape 11 - Audit des intégrations dépendant de l'ancien domaine

Le changement de domaine a probablement désynchronisé plusieurs intégrations qui pointaient encore sur l'URL Vercel précédente :

- **Webhooks Stripe** - paiements silencieusement cassés (`POST` sur une URL morte)
- **OAuth providers (Google, GitHub)** - login plante avec `redirect_uri_mismatch`
- **Google Analytics 4** - stream avec l'ancienne URL, certains rapports basés sur l'hostname sont incohérents
- **Google Search Console** - la property pointe sur l'ancien hostname

Cette étape **détecte ce qui est installé**, **corrige automatiquement** ce qui est CLI-able (Stripe, Resend déjà fait à l'Étape 10), et liste les **actions manuelles** restantes avec auto-open du dashboard. C'est **non négociable** : un webhook Stripe cassé silencieusement, c'est exactement le type de bug qui rate les paiements pendant des jours sans que personne s'en rende compte.

### 11.1 - Détecter les intégrations installées

Lance ce bloc une seule fois pour détecter ce qui est dans le projet :

```bash
WEB="<WEB_DIR>"
ENV="$WEB/.env"
PKG="$WEB/package.json"

has_env() { grep -q "^$1=" "$ENV" 2>/dev/null && echo yes || echo no; }
has_real_env() {
  # Skip placeholder / empty values (les bootstrap injectent des placeholders)
  local v
  v=$(grep "^$1=" "$ENV" 2>/dev/null | head -1 | cut -d= -f2- | tr -d '"')
  [ -n "$v" ] && ! echo "$v" | grep -qiE "placeholder|todo|xxx|change.?me|your-" && echo yes || echo no
}

echo "STRIPE=$(has_real_env STRIPE_SECRET_KEY)"
echo "GOOGLE_OAUTH=$(has_real_env AUTH_GOOGLE_ID)"
echo "GITHUB_OAUTH=$(has_real_env AUTH_GITHUB_ID)"
echo "GA4=$(has_real_env NEXT_PUBLIC_GA_ID)"
echo "RESEND=$(has_real_env RESEND_API_KEY)"
echo "BREVO=$(has_real_env BREVO_API_KEY)"
```

Capture chaque ligne `KEY=yes/no` en mémoire. Skip les blocs ci-dessous pour les intégrations qui retournent `no`.

### 11.2 - Auto-fix : webhook Stripe (si Stripe installé)

Si `STRIPE=yes`, exécuter le bloc ci-dessous. Il liste les webhook endpoints, identifie ceux dont l'URL contient `vercel.app`, et les met à jour vers `https://<domain>/api/webhooks/stripe` (ou tout autre path déjà configuré sur le webhook - on remplace seulement le host).

```bash
NEW_DOMAIN="<domain>"
PAYLOAD=$(stripe webhook_endpoints list --limit 30 2>/dev/null) || { echo "STRIPE_FIX=cli_error"; exit 0; }
echo "$PAYLOAD" | node -e "
const data = JSON.parse(require('fs').readFileSync(0, 'utf8'));
const obsolete = (data.data || []).filter(w => /\.vercel\.app/.test(w.url));
if (obsolete.length === 0) { console.log('STRIPE_FIX=none'); process.exit(0); }
const NEW = process.env.NEW_DOMAIN;
for (const w of obsolete) {
  const newUrl = w.url.replace(/https:\/\/[^/]*\.vercel\.app/, 'https://' + NEW);
  console.log('PATCH=' + w.id + '|' + w.url + '|' + newUrl);
}
" | while IFS='|' read -r tag ID OLD NEW_URL; do
  [ "$tag" = "PATCH" ] || continue
  stripe webhook_endpoints update "$ID" --url "$NEW_URL" >/dev/null 2>&1 \
    && echo "STRIPE_FIX_OK=$ID|$OLD → $NEW_URL" \
    || echo "STRIPE_FIX_FAIL=$ID|$OLD"
done
```

Selon la sortie :
- `STRIPE_FIX=none` → rien à corriger, aucun webhook vercel.app trouvé. Skip silencieux.
- `STRIPE_FIX_OK=...` → annoncer à l'user : `✅ Webhook Stripe mis à jour : <old> → <new>`. Tester en re-listant : `stripe webhook_endpoints retrieve <id> --output json | grep url`.
- `STRIPE_FIX_FAIL=...` → mettre dans la pile des actions manuelles (cf. 11.5) et logguer la cause (probablement permission API key restreinte).
- `STRIPE_FIX=cli_error` → la CLI Stripe n'est pas authentifiée. Re-déclencher `_setup-stripe-cli` puis retry.

### 11.3 - Auto-fix : variables d'env des Cloudflare Workers

`/add-cron` et la variante CF de `/add-automation` écrivent l'URL Vercel directement dans le `wrangler.toml` du Worker (section `[vars]`). Quand le domaine change, le Worker continue à pinger l'ancienne URL → cron silencieusement cassé.

Lance le bloc ci-dessous une seule fois. Il scanne tous les `wrangler.toml` du repo, patche les URLs qui contiennent `.vercel.app`, et redéploie chaque Worker affecté.

```bash
NEW_DOMAIN="<domain>"
# Search the whole project (not just WEB_DIR) - workers can live in apps/worker/
# in a monorepo or at the repo root in a single-project layout.
REPO_ROOT=$(cd "<WEB_DIR>" && git rev-parse --show-toplevel 2>/dev/null || echo "<WEB_DIR>")

WT_LIST=$(find "$REPO_ROOT" -name "wrangler.toml" -not -path "*/node_modules/*" -not -path "*/.next/*" 2>/dev/null)

if [ -z "$WT_LIST" ]; then
  echo "CF_WORKERS_FIX=no_workers"
else
  echo "$WT_LIST" | while read -r WT; do
    if grep -qE "https?://[^\"']*\.vercel\.app" "$WT"; then
      # Use a node script to do a safe replace (sed is fragile with TOML quoting).
      OLD_CONTENT=$(cat "$WT")
      NEW_CONTENT=$(node -e "
        const s = require('fs').readFileSync('$WT','utf8');
        const out = s.replace(/https?:\/\/[^\"'\\s]*\.vercel\.app/g, 'https://' + process.env.NEW_DOMAIN);
        process.stdout.write(out);
      ")
      if [ "$OLD_CONTENT" != "$NEW_CONTENT" ]; then
        printf '%s' "$NEW_CONTENT" > "$WT"
        echo "CF_WORKER_PATCHED=$WT"
        # Redeploy from the worker's directory
        WORKER_DIR=$(dirname "$WT")
        (cd "$WORKER_DIR" && npx wrangler deploy 2>&1 | tail -3) \
          && echo "CF_WORKER_REDEPLOYED=$WT" \
          || echo "CF_WORKER_REDEPLOY_FAILED=$WT"
      fi
    fi
  done
fi
```

Selon la sortie :
- `CF_WORKERS_FIX=no_workers` → aucun Worker dans le projet, skip silencieux.
- `CF_WORKER_PATCHED=<path>` sans `CF_WORKER_REDEPLOYED` → le fichier est patché mais le redéploiement a échoué. Lire la sortie de `wrangler deploy` ci-dessus pour comprendre (auth ? account_id manquant ?).
- `CF_WORKER_REDEPLOYED=<path>` → ✅ annoncer à l'user `✅ Worker Cloudflare <name> redéployé avec la nouvelle URL`.

⚠️ Cas spécial **`scripts/wrangler.toml` du db-backup mutualisé** : ce Worker est hors repo (`~/.db-backup-worker/wrangler.toml`) et ne contient pas d'URL Vercel - il n'est pas concerné. Le `find` ci-dessus ne le touche pas (il scanne uniquement le repo du projet).

### 11.4 - Auto-fix : variables d'env des Render Services

`/add-agent` et la variante Render de `/add-automation` lisent l'URL de l'app via une env var sur Render (typiquement `APP_URL` ou `NEXT_PUBLIC_APP_URL`). Render n'a aucun lien automatique avec Vercel : si `NEXT_PUBLIC_APP_URL` change côté Vercel, Render garde l'ancienne valeur.

Lance le bloc ci-dessous si `RENDER_API_KEY` est disponible dans l'environnement utilisateur (sinon skip silencieusement - le user n'a probablement pas de service Render).

```bash
NEW_DOMAIN="<domain>"
if [ -z "$RENDER_API_KEY" ]; then
  echo "RENDER_FIX=no_api_key"
else
  # 1. List all services on the user's Render account
  SERVICES_JSON=$(curl -sS -H "Authorization: Bearer $RENDER_API_KEY" \
    "https://api.render.com/v1/services?limit=50" 2>/dev/null)
  if [ -z "$SERVICES_JSON" ] || echo "$SERVICES_JSON" | grep -q '"message"'; then
    echo "RENDER_FIX=api_error"
  else
    SERVICE_IDS=$(echo "$SERVICES_JSON" | node -e "
      const d = JSON.parse(require('fs').readFileSync(0,'utf8'));
      (d || []).forEach(s => console.log((s.service||s).id));
    ")

    if [ -z "$SERVICE_IDS" ]; then
      echo "RENDER_FIX=no_services"
    else
      echo "$SERVICE_IDS" | while read -r SID; do
        [ -z "$SID" ] && continue
        # 2. Get env vars for this service
        EV=$(curl -sS -H "Authorization: Bearer $RENDER_API_KEY" \
          "https://api.render.com/v1/services/$SID/env-vars?limit=50" 2>/dev/null)
        STALE=$(echo "$EV" | node -e "
          const d = JSON.parse(require('fs').readFileSync(0,'utf8'));
          (d || []).forEach(e => {
            const ev = e.envVar || e;
            if (ev.value && /https?:\/\/[^\s\"']*\.vercel\.app/.test(ev.value)) {
              const nv = ev.value.replace(/https?:\/\/[^\s\"']*\.vercel\.app/g, 'https://' + process.env.NEW_DOMAIN);
              console.log(ev.key + '|' + ev.value + '|' + nv);
            }
          });
        ")
        [ -z "$STALE" ] && continue

        # 3. Patch each stale env var via PUT
        echo "$STALE" | while IFS='|' read -r KEY OLD_VAL NEW_VAL; do
          curl -sS -X PUT -H "Authorization: Bearer $RENDER_API_KEY" \
            -H "Content-Type: application/json" \
            -d "{\"value\":\"$NEW_VAL\"}" \
            "https://api.render.com/v1/services/$SID/env-vars/$KEY" >/dev/null \
            && echo "RENDER_PATCHED=$SID:$KEY ($OLD_VAL → $NEW_VAL)" \
            || echo "RENDER_PATCH_FAILED=$SID:$KEY"
        done

        # 4. Trigger a redeploy so the new env vars actually take effect
        curl -sS -X POST -H "Authorization: Bearer $RENDER_API_KEY" \
          -H "Content-Type: application/json" \
          -d '{"clearCache":"do_not_clear"}' \
          "https://api.render.com/v1/services/$SID/deploys" >/dev/null \
          && echo "RENDER_REDEPLOYED=$SID" \
          || echo "RENDER_REDEPLOY_FAILED=$SID"
      done
    fi
  fi
fi
```

Selon la sortie :
- `RENDER_FIX=no_api_key` ou `RENDER_FIX=no_services` → silencieux, l'user n'a pas de service Render à corriger.
- `RENDER_FIX=api_error` → erreur d'auth/réseau, surface le message et passe en manuel (lien dashboard Render dans 11.5).
- `RENDER_PATCHED=<id>:<key>` + `RENDER_REDEPLOYED=<id>` → ✅ annoncer `✅ Service Render <id> mis à jour (X env vars patchées) + redéploiement lancé`.

⚠️ Le redéploiement Render prend 2-5 min - pas besoin d'attendre dans ce flow. Mentionner à l'user qu'il peut surveiller via `https://dashboard.render.com`.

### 11.5 - Actions manuelles requises

Pour chaque intégration détectée qui ne peut PAS être auto-fixée, exécuter un mini-bloc structuré identique. Le pattern :
1. Auto-ouvrir le dashboard avec `open-url.mjs`
2. Afficher les valeurs exactes à coller (jamais "ajoute ton URL" - toujours `https://<domain>/...` formaté)
3. Attendre `"c'est fait"` de l'user
4. Probe minimal après confirmation (quand possible)

#### Si `GOOGLE_OAUTH=yes`

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/open-url.mjs" "https://console.cloud.google.com/apis/credentials"
```

Affiche :

> ⚠️ **Google OAuth - action manuelle (pas d'API)**
>
> J'ai ouvert ta console Google Cloud. Sélectionne ton **OAuth 2.0 Client ID** (celui créé par `/add-google-auth`), puis :
>
> 1. Section **Origines JavaScript autorisées** → bouton **+ AJOUTER UN URI** :
>    `https://<domain>`
> 2. Section **URI de redirection autorisés** → bouton **+ AJOUTER UN URI** :
>    `https://<domain>/api/auth/callback/google`
> 3. **N'efface pas** les anciennes URLs `*.vercel.app` (elles servent de fallback de test).
> 4. Clic **Enregistrer**.
>
> Dis-moi **"c'est fait"** quand c'est terminé.

Après confirmation : pas de probe possible (Google ne fail qu'au moment du click utilisateur). Affiche :
> ℹ️ Si après save tu vois encore `redirect_uri_mismatch`, c'est la propagation Google (jusqu'à 5 min). Retente.

#### Si `GITHUB_OAUTH=yes`

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/open-url.mjs" "https://github.com/settings/developers"
```

Affiche :

> ⚠️ **GitHub OAuth - action manuelle (pas d'API)**
>
> J'ai ouvert tes OAuth Apps GitHub. Sélectionne celle créée par `/add-github-auth`, puis :
>
> 1. **Homepage URL** → remplace par `https://<domain>`
> 2. **Authorization callback URL** → remplace par `https://<domain>/api/auth/callback/github`
> 3. Clic **Update application**.
>
> Note : contrairement à Google, GitHub n'autorise qu'**une seule** callback URL par app - pas de fallback Vercel possible. Si tu veux garder l'URL Vercel pour des tests, crée une seconde OAuth App.
>
> Dis-moi **"c'est fait"**.

#### Si `GA4=yes`

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/open-url.mjs" "https://analytics.google.com/"
```

Affiche :

> ⚠️ **Google Analytics 4 - action manuelle**
>
> J'ai ouvert GA. Va sur :
>
> 1. **Admin (⚙️ en bas à gauche)** → ta property → **Flux de données** (Data Streams)
> 2. Sélectionne le flux web existant
> 3. Bouton **Modifier l'URL** → mets `https://<domain>` (sans slash final)
> 4. Save
>
> Note : ça ne casse pas tes données existantes - GA4 ne filtre pas par URL de stream, c'est juste un label. Mais certains rapports basés sur le hostname seront plus propres.
>
> Dis-moi **"c'est fait"**.

#### Note sur Google Search Console

Si l'user utilise `/gsc`, lui rappeler à part :

> ℹ️ **Google Search Console** - Search Console fonctionne par **property**, pas par stream. L'ancienne property `*.vercel.app` reste valide pour ses données passées. Pour le nouveau domaine, lance `/gsc` (ou ajoute manuellement `https://<domain>` sur https://search.google.com/search-console). Pas une urgence, peut être fait plus tard.

### 11.6 - Récap audit

Après tous les auto-fix et confirmations user, afficher un récap structuré :

> ✅ **Audit des intégrations terminé**
>
> **Automatiquement corrigé :**
> - [✓ Webhook Stripe `wh_xxx` → https://... - si applicable]
> - [✓ Cloudflare Worker `<name>` redéployé avec la nouvelle URL - si applicable]
> - [✓ Render Service `<id>` : X env vars patchées + redéploiement lancé - si applicable]
> - [✓ Resend domain (cf. Étape 10) si applicable]
>
> **Action manuelle confirmée par toi :**
> - [✓ Google OAuth - redirect URI ajoutée]
> - [✓ GA4 - stream URL mise à jour]
> - [etc.]
>
> **Non installé, donc rien à faire :**
> - [GitHub OAuth, Stripe, etc. - selon ce qui retourne `no` au 11.1]

Si une auto-correction a échoué (STRIPE_FIX_FAIL) ou si l'user a skippé une action manuelle, le lister explicitement dans une 4ᵉ rubrique **À faire plus tard** avec l'URL du dashboard et les valeurs à coller.

---

## Étape 12 - Commit & Deploy

Si des fichiers ont été modifiés (remplacement d'URLs vercel.app, mise à jour CLAUDE.md, etc.) :

1. Commit les changements :
   ```bash
   git add -A && git commit -m "fix(seo): replace vercel.app URLs with custom domain <domain>"
   ```
2. Push pour déclencher le déploiement :
   ```bash
   git push
   ```

---

## Étape 13 - Confirmer

Résumer tout ce qui a été fait :

> ✅ **Domaine connecté !** Ton app est maintenant accessible sur **https://<domain>**
>
> **Architecture mise en place :**
> - <Registrar> (registrar) → Cloudflare (DNS) → Vercel (hébergement)

Si Email Routing configuré, ajouter :
> - Emails reçus sur `contact@<domain>` → redirigés vers `<adresse>`

Si Resend configuré, ajouter :
> - Emails envoyés depuis `contact@<domain>` via Resend

Les rappels OAuth / Stripe / Analytics sont déjà couverts par l'Étape 11 - ne pas les répéter ici.

Terminer avec :
> Le certificat HTTPS est géré automatiquement par Vercel.
