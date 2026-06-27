<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: rotate-secret
description: Replace a secret (API key, OAuth credential, generated token) safely in an existing project. Lists the rotatable secrets, points the user to the right provider dashboard with click-by-click instructions, captures the new value (or auto-generates it for self-managed secrets), and updates everywhere it lives - local .env, Vercel production/preview/development. Use when a secret has leaked, when an employee leaves, after suspected compromise, or for periodic rotation.
argument-hint: "[secret name (optional)]"
---


## ⚠️ Avant tout appel à `vercel` (à faire AVANT toute autre commande de cette skill qui touche Vercel)

```bash
eval "$(node "${CLAUDE_SKILL_DIR}/../../scripts/_read-user-env.mjs" 2>/dev/null || true)"
```

Cette ligne charge `VERCEL_TOKEN` depuis User scope si absent dans `process.env`. Sans ça, certaines commandes peuvent échouer silencieusement.


# Rotate Secret - Renouveler une clé/secret en toute sécurité

Tu remplaces UNE clé sensible (API key tierce, secret OAuth, token interne) par une nouvelle valeur, partout où elle vit. Tu parles en français à l'utilisateur. Public **non-tech** : zéro jargon gratuit, zéro commande à taper côté user.


## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce chaque action avec `↳ …` puis marque `✅` une fois terminée. À la fin, conclure par un message clair (succès ou erreur explicite). **Jamais** les noms internes `_push-env-vars`, `_generate-secret`, etc. - décris en langage simple ("je sécurise ta nouvelle clé partout", "je génère une valeur aléatoire").


## Public non-tech : règles de langage

- Ne dis pas *"rotate"* / *"rotater"* - dis ***"renouveler"*** ou ***"remplacer"***
- Ne dis pas *"secret"* tout court - dis ***"clé secrète"***, ***"identifiant"***, ***"token"*** selon le contexte
- Ne dis pas *"env var"* - dis ***"variable d'environnement"*** ou directement ***"clé"***
- Pas de *"production"* / *"preview"* en jargon Vercel - dis ***"ton site en ligne"*** / ***"tes versions de test"***
- Aucune commande à taper. Si une action user est nécessaire (cliquer dans un dashboard), donne des étapes click-by-click numérotées en langage simple.


---

## Step 0 - Sanity check

Vérifie que tu es dans un projet hypervibe (`.env` existe ou est attendu). Si pas de `.env` ni `.vercel/project.json` → abort avec un message clair (*"Cette commande s'utilise dans un projet existant, pas en racine."*).


## Step 1 - Identifier le secret à renouveler

### 1.a - Si l'utilisateur a passé un argument

Si `$ARGUMENTS` non vide, considère que c'est le nom du secret. Match insensible à la casse contre les clés présentes dans `.env` (et accepte les noms partiels - *"stripe"* matche `STRIPE_SECRET_KEY`). Si match unique → `SECRET_NAME` capturé. Si ambigu (plusieurs matches) → propose un menu. Si zéro match → traite comme si pas d'argument.

### 1.b - Si pas d'argument (ou ambigu)

Liste les secrets **rotables** présents dans `.env`, classés par provider :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/list-rotatable-secrets.mjs"
```

Ce script lit `.env`, filtre pour les patterns connus, et affiche un menu organisé. Si le script n'existe pas ou ne renvoie rien d'utile, fallback : grep `.env` toi-même pour les patterns suivants et affiche un menu en français.

**Patterns rotables connus :**

| Pattern | Provider / Catégorie |
|---|---|
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_*` | Stripe |
| `BREVO_API_KEY` | Brevo |
| `RESEND_API_KEY` | Resend |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Google OAuth |
| `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | GitHub OAuth |
| `AUTH_SECRET`, `CRON_SECRET`, `*_WEBHOOK_SECRET`, `INTERNAL_*_SECRET` | Auto-générable (interne au projet) |
| `DATABASE_URL`, `*_DATABASE_URL` | Neon (cas particulier - voir Step 4 spécial) |
| `CLOUDFLARE_API_TOKEN`, `R2_*_KEY` | Cloudflare |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` | LLM providers |
| Autre `*_SECRET` ou `*_KEY` ou `*_TOKEN` | Inconnu - demander à l'user où aller |

**Menu user-facing (exemple) :**

> Quelle clé veux-tu renouveler ?
>
> **Paiements**
>   1. Stripe - clé secrète serveur (`STRIPE_SECRET_KEY`)
>   2. Stripe - secret webhook (`STRIPE_WEBHOOK_SECRET`)
>
> **Email**
>   3. Brevo - clé API (`BREVO_API_KEY`)
>
> **Connexion**
>   4. Google - identifiant et secret OAuth (`AUTH_GOOGLE_ID` + `AUTH_GOOGLE_SECRET`)
>
> **Internes au projet**
>   5. Mot de passe sécurisé NextAuth (`AUTH_SECRET`)
>   6. Token de tâches planifiées (`CRON_SECRET`)
>
> **Autres**
>   7. Une clé qui n'est pas dans la liste - dis-moi son nom

Capture le choix dans `SECRET_NAME` (ou plusieurs si l'item couvre une paire `ID+SECRET`, comme OAuth).


## Step 2 - Détecter le provider et préparer les instructions

Selon le pattern de `SECRET_NAME`, identifie le provider et sélectionne la stratégie :

### Catégorie A : Auto-générable (`AUTH_SECRET`, `CRON_SECRET`, `*_WEBHOOK_SECRET` non-Stripe, `INTERNAL_*_SECRET`)

→ Strategy = `auto-generate`. Pas d'action user nécessaire, on régénère une valeur aléatoire avec `_generate-secret`.

### Catégorie B : Provider tiers connu

→ Strategy = `external-rotate`. On va guider l'user pour aller régénérer chez le provider, puis capturer la nouvelle valeur.

Tableau des providers connus :

| Pattern | URL dashboard | Instructions click-by-click |
|---|---|---|
| `STRIPE_SECRET_KEY` | https://dashboard.stripe.com/apikeys | "Va dans **Developers → API keys**, repère la ligne **Secret key**, clique sur le bouton **Roll key** (icône cercle avec flèche), confirme dans la pop-up. Copie la nouvelle valeur (commence par `sk_live_…` ou `sk_test_…`)." |
| `STRIPE_WEBHOOK_SECRET` | https://dashboard.stripe.com/webhooks | "Va dans **Developers → Webhooks**, ouvre l'endpoint qui correspond à ton site, clique **Reveal** à côté de **Signing secret**, puis sur l'icône de régénération à droite. Copie la nouvelle valeur (commence par `whsec_…`)." |
| `BREVO_API_KEY` | https://app.brevo.com/security/api-keys | "Va dans **SMTP & API → API keys**. Trouve l'ancienne clé, clique sur les **3 points** à droite → **Revoke**. Puis **Create a new API key**, copie la nouvelle valeur." |
| `RESEND_API_KEY` | https://resend.com/api-keys | "Trouve l'ancienne clé, clique sur **⋯ → Delete**. Puis **Create API Key** en haut à droite, donne-lui un nom (ex: 'production'), copie la nouvelle valeur (commence par `re_…`)." |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | https://console.cloud.google.com/apis/credentials | "Va dans **APIs & Services → Credentials**. Ouvre l'OAuth client ID de ton projet. À droite, clique **Reset Secret** et confirme. Copie le nouveau **Client secret** (l'ID lui-même ne change pas, seul le secret est renouvelé)." |
| `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` | https://github.com/settings/developers | "Ouvre **OAuth Apps** dans la sidebar. Clique sur l'app de ton projet. Clique **Generate a new client secret**. Copie la nouvelle valeur tout de suite (elle ne sera plus affichée après)." |
| `OPENAI_API_KEY` | https://platform.openai.com/api-keys | "Trouve l'ancienne clé, clique sur l'icône **🗑️**. Puis **+ Create new secret key**, copie la nouvelle valeur (commence par `sk-…`)." |
| `ANTHROPIC_API_KEY` | https://console.anthropic.com/settings/keys | "Trouve l'ancienne clé, clique **⋯ → Delete**. Puis **Create Key**, copie la nouvelle valeur." |

Si le pattern ne match aucune entrée connue → demande à l'user :

> *Cette clé (`<NAME>`) ne correspond à aucun fournisseur que je connais. Donne-moi l'URL où tu peux aller la régénérer, et je te guide dessus.*

Stocke `PROVIDER_URL` et `PROVIDER_INSTRUCTIONS`.

### Catégorie C : Cas particuliers

- `DATABASE_URL` Neon → Strategy = `neon-special`. Renouveler le mot de passe du rôle Postgres via l'API REST Neon (clé du coffre) ou le dashboard. Beaucoup plus rare et délicat - voir Step 4 dédié.
- `CLOUDFLARE_API_TOKEN` → Strategy = `external-rotate` avec URL https://dash.cloudflare.com/profile/api-tokens, instructions : "Trouve le token, clique **Roll**, confirme."


## Step 3 - Récupérer la nouvelle valeur

### Si Strategy = `auto-generate`

Invoke `_generate-secret` (format `hex`, length `32` par défaut, ou `base64url`/`64` pour les `AUTH_SECRET` NextAuth qui préfère plus long). Capture `NEW_VALUE`.

Affiche à l'user :

> *Pas besoin que tu fasses quoi que ce soit pour cette clé - elle est interne à ton projet, je l'ai régénérée pour toi.*

### Si Strategy = `external-rotate`

Affiche les instructions :

> ## Étape pour toi
>
> 1. Ouvre cette page : <PROVIDER_URL>
> 2. <PROVIDER_INSTRUCTIONS>
> 3. Reviens ici et colle la nouvelle valeur dans ta réponse.
>
> ⚠️ **Important** : ne ferme pas l'onglet et ne navigue pas ailleurs avant d'avoir copié la valeur. Certains providers (GitHub, Resend) ne l'affichent qu'**une seule fois**.

Attends la réponse user. Capture `NEW_VALUE`. **N'affiche jamais** la valeur dans tes propres réponses (ni en clair ni partiellement) - même pas pour confirmer.

### Si Strategy = `neon-special`

Voir Step 4 dédié.


## Step 4 - Pousser la nouvelle valeur partout

### Cas standard (toutes catégories sauf `neon-special`)

Invoke `_push-env-vars` avec :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/push-env-vars.mjs" "<SECRET_NAME>=<NEW_VALUE>"
```

(target par défaut = production + preview, le script gère le bon placement selon le pattern)

Si l'user veut écraser dev aussi (rare, mais utile si le secret en dev est compromis) :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/push-env-vars.mjs" --target=all "<SECRET_NAME>=<NEW_VALUE>"
```

→ Pour l'utilisateur : *"Je remplace ta nouvelle clé partout : sur ton ordi local et sur ton site en ligne."*

### Cas spécial Neon (`DATABASE_URL` rotation)

C'est plus complexe : il faut renouveler le mot de passe du rôle Postgres côté Neon, capturer la nouvelle URL complète, puis la pousser.

**Voie automatique - API REST Neon** (clé `NEON.api_key` du coffre-fort) :
```bash
NTOK=$(node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get NEON api_key)
# 1. identifier project_id + branch_id + role à partir du host de DATABASE_URL :
curl -s -H "Authorization: Bearer $NTOK" "https://console.neon.tech/api/v2/projects?limit=400"
# 2. reset du mot de passe du rôle (renvoie la nouvelle connection_uri) :
curl -s -X POST -H "Authorization: Bearer $NTOK" \
  "https://console.neon.tech/api/v2/projects/{project_id}/branches/{branch_id}/roles/{role_name}/reset_password"
```
La réponse contient le nouveau mot de passe / la nouvelle URI. Reconstruire la `DATABASE_URL` complète. (Pattern `_get-secret` pour `NTOK` : RC 2/3 → unlock ; RC 4 → ajouter `NEON` au coffre.)

**Voie manuelle (fallback dashboard) :**
Affiche à l'user :
> 1. Va sur https://console.neon.tech/
> 2. Ouvre le projet correspondant
> 3. Dans l'onglet **Roles & Databases**, trouve le rôle (souvent `neondb_owner`)
> 4. Clique **⋯ → Reset password**
> 5. Copie la nouvelle URL de connexion complète depuis l'onglet **Connection details** et colle-la ici

Capture la nouvelle `DATABASE_URL`. Pousse via `_push-env-vars`.

⚠️ **Important Neon** : la rotation du mot de passe coupe immédiatement les connexions actives. Le redéploiement Vercel suivant utilisera la nouvelle URL - mais la prod a 30-60s de coupure le temps que le nouveau deploy prenne le relais. Préviens l'user :

> *⚠️ Ton site va être brièvement indisponible (30-60 secondes) le temps que la nouvelle base de données soit prise en compte. Je vais déclencher le redéploiement maintenant.*


## Step 4bis - Mettre à jour le coffre-fort si la clé y vit aussi

Certaines clés sont **globales** et ont le **coffre-fort comme source de vérité** : Brevo/Resend (recopiées dans chaque projet par `/add-email`), Cloudflare/Hostinger/Neon-api (lues par le tooling). Si tu renouvelles l'une d'elles, mets **aussi** le coffre à jour - sinon il garde l'ancienne valeur et un futur projet recopierait la clé périmée.

Mapping clé → item coffre : `BREVO_API_KEY`→`BREVO.api_key` · `RESEND_API_KEY`→`RESEND.api_key` · `CLOUDFLARE_API_TOKEN`/`CF_API_TOKEN`→`CLOUDFLARE.api_token` · `HOSTINGER_API_TOKEN`→`HOSTINGER.api_token` · `NEON_API_KEY`→`NEON.api_key`. (`DATABASE_URL` n'est **pas** concerné - secret par-projet, pas une clé globale.)

Si `SECRET_NAME` est dans ce mapping, écris la nouvelle valeur dans le coffre (la valeur passe par une variable d'env, jamais en argv ni affichée) :

```bash
VAULT_PATH="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" VITEM="<ITEM coffre>" VFIELD="<champ>" NEW_VALUE="<NEW_VALUE>" \
node --input-type=module -e '
import { pathToFileURL } from "node:url";
const { putItem } = await import(pathToFileURL(process.env.VAULT_PATH).href);
console.log("vault:" + putItem(process.env.VITEM, [{ name: process.env.VFIELD, value: process.env.NEW_VALUE, type: "secret" }]));
'
```

`vault:updated` attendu. Si le coffre est verrouillé (erreur), lancer `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" unlock` puis recommencer.

## Step 5 - Propager aux autres runtimes (Cloudflare Workers, Render)

`_push-env-vars` ne couvre QUE Vercel + `.env` local. **Certains secrets sont aussi utilisés dans d'autres runtimes** - Cloudflare Workers (cron, dispatcher) et Render Services (agents, automations) - où il faut les pousser séparément, sinon le runtime continue à utiliser l'ancienne valeur et plante au prochain run.

### Table de propagation

| Secret | Vercel | Cloudflare Worker | Render Service |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | ✅ (déjà fait au Step 4) | - | ✅ (agent) |
| `RESEND_API_KEY` | ✅ | - | ✅ (agent si emails) |
| `BREVO_API_KEY` | ✅ | - | ✅ (agent si emails) |
| `CRON_SECRET` | ✅ | ✅ (worker call-back vers Next.js) | - |
| `DATABASE_URL` | ✅ | - | ✅ (agent lit la DB) |
| `CLOUDFLARE_API_TOKEN` | ✅ (si NEXT_PUBLIC) | - | ✅ (agent pgvector / Workers AI) |
| `AUTH_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, OAuth secrets | ✅ uniquement | - | - |
| Tout autre secret applicatif | ✅ uniquement | - | - |

Si le secret rotaté n'est PAS dans la table → skip ce step.

Si le secret EST dans la table avec une coche Cloudflare ou Render → exécute le bloc correspondant.

### Push vers Cloudflare Workers (si applicable)

```bash
SECRET_NAME="<SECRET_NAME>"
NEW_VALUE="<NEW_VALUE>"
# wrangler s'authentifie via CLOUDFLARE_API_TOKEN (qui vit dans le coffre, plus en env) - l'injecter inline.
export CLOUDFLARE_API_TOKEN=$(node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get CLOUDFLARE api_token 2>/dev/null)
REPO_ROOT=$(git -C "<WEB_DIR>" rev-parse --show-toplevel 2>/dev/null || echo "<WEB_DIR>")
WT_LIST=$(find "$REPO_ROOT" -name "wrangler.toml" -not -path "*/node_modules/*" -not -path "*/.next/*" 2>/dev/null)

if [ -z "$WT_LIST" ]; then
  echo "CF_PUSH=no_workers"
else
  echo "$WT_LIST" | while read -r WT; do
    # Vérifie si ce Worker utilise le secret en question (par convention il l'a
    # déclaré dans wrangler.toml [vars] ou dans son code source). On pousse
    # seulement si le Worker semble l'utiliser, pour éviter de polluer des
    # Workers non concernés.
    WORKER_DIR=$(dirname "$WT")
    if grep -rq "env\.${SECRET_NAME}\b" "$WORKER_DIR/src" 2>/dev/null || \
       grep -q "\b${SECRET_NAME}\b" "$WT" 2>/dev/null; then
      # Push as a Worker secret (encrypted at rest). `wrangler secret put` reads
      # from stdin to avoid leaking the value into shell history.
      printf '%s' "$NEW_VALUE" | (cd "$WORKER_DIR" && npx wrangler secret put "$SECRET_NAME" 2>&1) \
        && echo "CF_PUSH_OK=$WT:$SECRET_NAME" \
        || echo "CF_PUSH_FAILED=$WT:$SECRET_NAME"
    fi
  done
fi
```

Selon la sortie :
- `CF_PUSH=no_workers` → l'user n'a pas de CF Worker, skip silencieux.
- `CF_PUSH_OK=...` → annoncer `✅ Worker Cloudflare <name> : ${SECRET_NAME} mise à jour`.
- `CF_PUSH_FAILED=...` → surface l'erreur, propose à l'user de pousser manuellement avec `npx wrangler secret put <SECRET_NAME>` dans le dossier du Worker.

### Push vers Render Services (si applicable)

```bash
SECRET_NAME="<SECRET_NAME>"
NEW_VALUE="<NEW_VALUE>"
# Render = full API REST, clé dans le coffre (plus d'env var RENDER_API_KEY).
RENDER_API_KEY=$(node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get RENDER api_key 2>/dev/null)
if [ -z "$RENDER_API_KEY" ]; then
  echo "RENDER_PUSH=no_api_key"
else
  SERVICES_JSON=$(curl -sS -H "Authorization: Bearer $RENDER_API_KEY" \
    "https://api.render.com/v1/services?limit=50" 2>/dev/null)
  if [ -z "$SERVICES_JSON" ]; then
    echo "RENDER_PUSH=api_error"
  else
    echo "$SERVICES_JSON" | node -e "
      const d = JSON.parse(require('fs').readFileSync(0,'utf8'));
      (d || []).forEach(s => console.log((s.service||s).id));
    " | while read -r SID; do
      [ -z "$SID" ] && continue
      # Check if this service has the env var declared (we don't push to
      # services that don't already use it - that would clutter their config)
      HAS=$(curl -sS -H "Authorization: Bearer $RENDER_API_KEY" \
        "https://api.render.com/v1/services/$SID/env-vars?limit=100" 2>/dev/null | \
        node -e "
          const d = JSON.parse(require('fs').readFileSync(0,'utf8'));
          const found = (d || []).some(e => (e.envVar||e).key === process.env.SECRET_NAME);
          console.log(found ? 'yes' : 'no');
        ")
      if [ "$HAS" = "yes" ]; then
        # Update via PUT - Render's API treats this as an upsert.
        curl -sS -X PUT -H "Authorization: Bearer $RENDER_API_KEY" \
          -H "Content-Type: application/json" \
          -d "{\"value\":\"$NEW_VALUE\"}" \
          "https://api.render.com/v1/services/$SID/env-vars/$SECRET_NAME" >/dev/null \
          && echo "RENDER_PUSH_OK=$SID:$SECRET_NAME" \
          || echo "RENDER_PUSH_FAILED=$SID:$SECRET_NAME"
        # Trigger redeploy - Render only picks up new env values on next deploy
        curl -sS -X POST -H "Authorization: Bearer $RENDER_API_KEY" \
          -H "Content-Type: application/json" -d '{}' \
          "https://api.render.com/v1/services/$SID/deploys" >/dev/null \
          && echo "RENDER_REDEPLOY=$SID"
      fi
    done
  fi
fi
```

Selon la sortie :
- `RENDER_PUSH=no_api_key` → silencieux, l'user n'a pas de Render configuré.
- `RENDER_PUSH_OK=...` + `RENDER_REDEPLOY=...` → annoncer `✅ Service Render <id> : ${SECRET_NAME} mise à jour + redéploiement lancé (~2-5 min)`.
- `RENDER_PUSH_FAILED=...` → surface l'erreur, propose lien `https://dashboard.render.com` pour fix manuel.

⚠️ **Si l'auto-push échoue partiellement** (ex: Vercel OK mais Render KO) : **ne pas conclure tant que toutes les targets ne sont pas synchronisées**. Une rotation partielle signifie que certains runtimes utilisent l'ancienne clé (qui sera bientôt révoquée) → ils planteront. Insiste sur le fix manuel avant de passer au Step 6.


## Step 6 - Vérifier (best-effort)

Si possible, valide que la nouvelle valeur fonctionne avant de conclure :

| Pattern | Test de vérification |
|---|---|
| `STRIPE_SECRET_KEY` | `curl -fsSL https://api.stripe.com/v1/balance -u "<NEW_VALUE>:"` (devrait renvoyer 200) |
| `BREVO_API_KEY` | `curl -fsSL https://api.brevo.com/v3/account -H "api-key: <NEW_VALUE>"` |
| `RESEND_API_KEY` | `curl -fsSL https://api.resend.com/domains -H "Authorization: Bearer <NEW_VALUE>"` |
| `OPENAI_API_KEY` | `curl -fsSL https://api.openai.com/v1/models -H "Authorization: Bearer <NEW_VALUE>"` |
| `ANTHROPIC_API_KEY` | `curl -fsSL https://api.anthropic.com/v1/models -H "x-api-key: <NEW_VALUE>" -H "anthropic-version: 2023-06-01"` |
| Auto-generated | Pas de test possible (secret interne au projet) - skip |

Si test 200 → ✅ confirmé. Si erreur → préviens l'user que la valeur ne semble pas valide, propose de réessayer.

**Ne stocke jamais la valeur dans des fichiers temporaires en clair.** Passe-la en variable shell uniquement.


## Step 7 - Proposer le redéploiement

> ## ✅ Ta clé **<SECRET_NAME>** est renouvelée
>
> Elle est en place sur ton ordi (`.env`) et sur ton site en ligne (production + versions de test).
>
> **Pour que ce soit actif sur ton site**, il faut redéployer une fois. Tu veux que je le fasse maintenant ? *(c'est juste un `git commit --allow-empty` + push, ça déclenche un nouveau déploiement automatique sur Vercel - environ 1 minute)*

Si l'user dit oui :
```bash
git commit --allow-empty -m "chore: rotate <SECRET_NAME>"
git push
```

(Si le repo n'est pas connecté à Vercel via Git auto-deploy mais via GHA deploy, le `git push` déclenche le workflow GHA qui redéploie de toute façon. Identique côté user.)

Si non, dis-lui : *"OK, ce sera actif au prochain déploiement. Quand tu seras prêt, dis-moi 'déploie' et je m'en occupe."*


## Step 8 - Si l'ancienne valeur a fuité publiquement, conseil supplémentaire

Si l'user a déclenché cette commande parce que la clé a leak (commit GitHub public, screenshot, email envoyé par erreur), ajoute :

> 💡 Quelques choses en plus à faire de ton côté :
>
> 1. **Vérifie l'historique Git** si la fuite vient d'un commit : la valeur reste dans l'historique même après suppression du fichier. Si ton repo est public, considère qu'elle est compromise pour toujours et qu'il faut purger l'historique (`git filter-repo`) - dis-moi *"nettoie l'historique git pour cette clé"* et je te guide.
> 2. **Surveille les logs du provider** (Stripe, Brevo, etc.) sur les **24-48 prochaines heures** pour repérer une utilisation suspecte.
> 3. Si la clé a été utilisée hors de chez toi, contacte le support du provider - ils peuvent forcer la déconnexion et te donner les détails d'usage.


## Step 9 - CLAUDE.md (optionnel)

Si le projet a un `CLAUDE.md` et que la rotation fait suite à une fuite ou un offboarding employé, ajoute une ligne dans une section "Rotations" (créée si absente) :

```
- **YYYY-MM-DD** : <SECRET_NAME> rotée (raison : fuite / offboarding / périodique)
```

Cette traçabilité est utile pour audit interne et pour comprendre l'historique des secrets.

---

## Override en langage naturel

- *"renouvelle aussi ma clé Stripe"* (en cours d'une autre commande) : reprends Step 1 pour cette clé.
- *"j'ai changé d'avis, annule"* avant le push : ne fait rien, ne pousse pas, dit OK.
- *"renouvelle TOUTES mes clés tierces"* : itère sur les Strategy `external-rotate` une par une (déconseillé en pratique car l'user devra cliquer dans 5 dashboards différents - propose-lui de le faire en plusieurs fois).
