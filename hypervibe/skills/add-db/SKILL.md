<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-db
description: Add a Neon Postgres database to an existing T3 project. Provisions the database, configures Drizzle ORM, and pushes the schema. In a monorepo, creates a shared packages/db package.
argument-hint: ""
---

# Add DB - Neon Postgres Database

Adds a Neon Postgres database with Drizzle ORM to the current project. Can be called by `/bootstrap` or standalone on an existing project.

The deterministic core (provisioning, driver swap, schema push, env var push) is handled by `scripts/setup-db.mjs`. This SKILL takes care of the entry-side decisions (re-config detection, monorepo case, MCP availability) and the exit-side communication (CLAUDE.md update, summary).

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---

## Préflight - coffre-fort ouvert

Cette skill lit la clé Neon du coffre-fort → d'abord, s'assurer qu'il est déverrouillé (suivre **`_ensure-vault`**) : `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" status` → si `locked`/`expired`, lancer `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" unlock` (fenêtre, 1×/jour) ; si le coffre n'existe pas encore, déléguer à `_add-keyring`.

---

## Step 0 - Préflight : DB déjà configurée ?

**Avant toute chose**, invoke `_check-deps db` pour détecter si une DB cloud réelle est déjà branchée :

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" db)
db_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).db.ok)")
db_host=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).db.host || '')")
```

### Si `db_ok = true` → mode re-configuration

Une vraie DB cloud est déjà branchée (host : `$db_host`). Ne PAS lancer `setup-db.mjs` (il créerait un nouveau projet Neon → pollution du free tier). Ne PAS réécrire `drizzle.config.ts` ni le schema. Afficher un menu :

> ## 🗄️ Une base de données est déjà en place (host : `$db_host`)
>
> Qu'est-ce que tu veux faire ?
>
> 1. **Juste pousser le schema à la DB** (si tu as modifié le schema Drizzle sans encore le pusher) - équivalent à `pnpm db:push`
> 2. **Migrer vers une nouvelle DB Neon** (ex: changer de région, repartir d'un projet vierge) - ⚠️ **destructif** : toutes les données actuelles sont perdues. Je te guide pour créer le nouveau projet + bascule du `DATABASE_URL`
> 3. **Reset le schema actuel** (drop + recreate toutes les tables) - ⚠️ destructif, les données de la DB actuelle sont perdues
> 4. **Tout refaire à zéro** (utile seulement si ta config Drizzle est cassée - supprime d'abord `DATABASE_URL` du `.env` local)
> 5. **Autre chose** - dis-moi ce que tu veux

Attends la réponse.

**Selon la réponse** :

| Choix | Action |
|---|---|
| 1 (push schema seulement) | `cd <WEB_DIR> && pnpm db:push` (ou `pnpm drizzle-kit push`). Afficher le résultat. Skip au résumé final. |
| 2 (migrer vers nouvelle DB) | Confirmer avec l'user "tu confirmes perdre les données actuelles ?" → relance `setup-db.mjs --name <project-name>` (il provisionne un nouveau projet Neon et pousse le DATABASE_URL - il écrasera l'ancien dans `.env` et sur Vercel). Mentionner que l'ancien projet Neon reste sur le compte (l'user peut le supprimer manuellement dans dashboard.neon.tech s'il veut libérer une place). |
| 3 (reset schema) | Confirmer avec l'user → tenter `cd <WEB_DIR> && npx drizzle-kit drop` (selon Drizzle version). Si pas dispo, lister les tables existantes via `psql` ou la console Neon, puis DROP chacune via SQL, puis `pnpm db:push`. |
| 4 (tout refaire) | Abort : demander à l'user de supprimer `DATABASE_URL` du `.env`, puis relancer `/add-db`. |
| 5 (autre chose) | Demander précisions. Ne pas lancer le flow complet par défaut. |

**À la fin**, saute directement au **résumé final** (Step 8 ci-dessous).

### Si `db_ok = false` (pas encore configurée)

Continuer normalement au Step 1.

---

## Step 1 - Détection du contexte projet

Invoke the `_detect-project-root` internal skill to get `PROJECT_NAME`, `WEB_DIR`, `IS_MONOREPO`, and `IS_NEXTJS`.

- Si `IS_NEXTJS=no` → abort. Cette skill exige un projet Next.js.
- Si `IS_MONOREPO=yes` → **ne pas lancer le script** (il refuse `--monorepo` en v1). Aller directement au Step 2 (mode monorepo manuel).
- Si `IS_MONOREPO=no` → continuer au Step 3 ou Step 4 selon le mode d'accès Neon.

### Accès Neon - clé API depuis le coffre-fort

Tout passe par l'API REST Neon (`console.neon.tech/api/v2`) avec la clé `NEON.api_key` du coffre-fort. `setup-db.mjs` impose `region_id: "aws-eu-central-1"` (Francfort, à côté de Vercel `fra1`).

**Vérifier que la clé Neon est dans le coffre** (pattern `_get-secret`) :
```bash
VAULT="${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs"
node "$VAULT" get NEON api_key >/dev/null 2>&1; RC=$?
```
- **`RC=0`** → clé présente, passer au **Step 4** (provisioning REST via `setup-db.mjs`, qui lit la clé du coffre lui-même).
- **`RC=2/3`** (coffre verrouillé/expiré) → prévenir l'user, `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" unlock` (bloquant), retry.
- **`RC=4`** (clé absente) → la faire créer + ranger dans le coffre :
  > Pour créer ta base de données, j'ai besoin d'une clé Neon (une seule fois - je la range dans ton coffre-fort).
  > 1. Va sur https://console.neon.tech/app/settings/api-keys → **Create new API key** → copie-la.
  > 2. Une fenêtre va s'ouvrir : colle-la dedans (saisie masquée).
  ```bash
  node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name NEON --service Neon --fields "api_key:secret"
  ```
  Puis retry le `get` → **Step 4**.

(Legacy : `setup-db.mjs` accepte encore une `NEON_API_KEY` en env var comme fallback pendant la migration, mais le coffre est la source de vérité.)

---

## Step 2 - Mode monorepo (manuel, hors script)

Le script `setup-db.mjs` ne gère pas encore le cas monorepo (qui demande la création d'un package partagé `packages/db/` avec déplacement du schema/client/config). Procéder manuellement :

1. Créer le shared `packages/db` package :
   ```bash
   mkdir -p packages/db/src
   ```

2. Créer `packages/db/package.json` :
   ```json
   {
     "name": "@<project-name>/db",
     "private": true,
     "main": "./src/index.ts",
     "types": "./src/index.ts"
   }
   ```

3. Installer le driver dans le package :
   ```bash
   cd packages/db
   pnpm add @neondatabase/serverless drizzle-orm
   pnpm add -D drizzle-kit
   ```

4. Déplacer le schema, le client, et la config Drizzle dans `packages/db/src/`. Tous les apps (`apps/web`, `apps/worker`) doivent importer depuis `@<project-name>/db`.

5. Mettre à jour `apps/web` (et autres apps) pour importer la DB depuis le shared package au lieu des fichiers locaux.

6. Provisionner le projet Neon manuellement via l'API REST :
   ```bash
   curl -X POST "https://console.neon.tech/api/v2/projects" \
     -H "Authorization: Bearer $NEON_API_KEY" \
     -H "Content-Type: application/json" \
     -d '{"project":{"name":"<project-name>"}}'
   ```
   Récupérer la `connection_uri` pooled dans la réponse.

7. Pousser `DATABASE_URL=<connection-uri>` à la racine du monorepo via `_push-env-vars`.

8. `cd packages/db && npx drizzle-kit push`.

9. Sauter directement au Step 5 (Update CLAUDE.md) en passant `IS_MONOREPO=yes` à `_update-claude-md`.

---

## Step 3 - (supprimé : plus de provisioning MCP)

On provisionne **toujours** via l'API REST (`setup-db.mjs`, Step 4), qui garantit la région Francfort et lit la clé Neon depuis le coffre-fort. Le cas monorepo (Step 2) reste manuel mais utilise aussi la REST API.

---

## Step 4 - Lancer setup-db.mjs (provisioning REST, région Francfort)

Lance le script depuis le `WEB_DIR` :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/setup-db.mjs" \
  --name "<PROJECT_NAME>" \
  --web-dir "<WEB_DIR>"
```

Le script enchaîne 7 sous-étapes : preflight, list projects (avec warning si quota), create project Neon, install driver, swap Drizzle client en neon-http, push schema, push env vars.

### Pendant l'exécution

Le script affiche en direct :
- `▸ <étape>` quand il commence chaque sous-étape
- `✅ <résultat>` à la fin de chacune
- `⚠️ <warning>` pour les avertissements non-bloquants (quota Neon proche, conflit de nom)
- À la fin (succès OU échec), un **handoff banner** structuré
- En dernière ligne sur succès, un objet JSON parseable : `{"success":true,"projectId":"...","host":"...","projectName":"..."}`

Laisse passer la sortie en direct (pas de `> /tmp/...`, pas de capture). L'utilisateur veut voir le déroulé.

### Si succès

Marque l'étape ✅, capture `projectId` et `host` depuis le JSON final, et passe au Step 5.

Si le banner contient des warnings (ex: `NEON_QUOTA_NEAR_LIMIT`, `NEON_PROJECT_NAME_CONFLICT`), mentionne-les dans le résumé final mais ne bloque pas - le projet est provisionné.

### Si échec

1. **Lis l'erreur détaillée** : juste au-dessus du handoff banner.
2. **Identifie l'étape failed** dans le banner (`❌ Failed at: <step>`). Le nom mappe 1:1 sur une fonction du script - ouvre `setup-db.mjs` et lis la fonction pour comprendre.
3. **Diagnostique** :
   - `preflight` failed → généralement `NEON_API_KEY` manquante ou pas de Next.js / pas de Drizzle dans le projet → repasse au Step 1.
   - `listProjects` ou `createProject` failed → erreur Neon API. Souvent un quota dépassé (afficher le message d'erreur tel quel à l'user) ou une clé API expirée.
   - `installDriver` failed → erreur pnpm (réseau, registry). Retry à la main : `cd <WEB_DIR> && pnpm add @neondatabase/serverless`.
   - `swapDriver` failed → T3 a peut-être déplacé `src/server/db/index.ts`. Patche manuellement le fichier en t'inspirant du template dans `setup-db.mjs` step `swapDriver`.
   - `pushSchema` failed → le schéma a probablement un problème (table déjà existante avec un autre prefix, conflit de migrations). Lis l'erreur drizzle-kit, fix le schéma, et retente : `cd <WEB_DIR> && DATABASE_URL='<connection-uri>' npx drizzle-kit push`.
   - `pushEnvVars` failed → projet Neon provisionné + schéma pushé, mais l'env var n'est pas dans `.env`/Vercel. Récupère la connection URI depuis le state du script (visible dans les logs) et invoque `_push-env-vars DATABASE_URL=<uri>` manuellement.
4. **Continue** les étapes restantes manuellement en t'inspirant des fonctions du script.

---

## Step 5 - Update CLAUDE.md

Invoke `_update-claude-md` with:
- `stack`: `- **Database**: Neon PostgreSQL`
- `commands`:
  - `- \`pnpm db:push\` - Push schema to Neon`
  - `- \`pnpm db:studio\` - Open Drizzle Studio`
- `env-vars`: `- \`DATABASE_URL\` - Neon PostgreSQL connection string`
- `conventions`:
  - `- Data : Optimistic UI - l'interface se met à jour de façon réactive immédiatement, la base de données se synchronise en arrière-plan. Ne jamais bloquer l'UI en attendant la réponse du serveur.`
  - If `IS_MONOREPO=yes`, also add: `- DB : import from \`@<PROJECT_NAME>/db\`, jamais de chemin relatif cross-app.`

The helper is idempotent - re-running `/add-db` won't duplicate existing lines.

---

## Step 6 - Activer les sauvegardes automatiques [OBLIGATOIRE - NE JAMAIS SAUTER]

🚨 **Cette étape est obligatoire.** Tu dois absolument invoquer `add-backup-db` ici, même quand `/add-db` est appelée depuis `/bootstrap` ou une autre skill. **Sauter cette étape = bug grave** : l'utilisateur perd ses données si la DB plante, sans le savoir. Audit interne du 2026-05-16 a montré que ~36% des bootstraps oubliaient cette étape avant qu'on l'explicite - c'est la principale source de perte de données potentielle dans Hypervibe.

Le skill `add-backup-db` est idempotent (no-op si le projet est déjà enregistré) - donc aucune raison de skipper "par prudence".

```
Invoke skill: add-backup-db
With args: --quiet
```

**Capture le statut renvoyé par add-backup-db** (le caller, c'est-à-dire toi, doit décider quoi mettre dans le summary final selon ce statut) :

| Statut renvoyé | Que faire dans le summary |
|---|---|
| `ok:created` (worker créé pour la 1ère fois + projet enregistré) | Ajouter ligne "✅ Sauvegardes auto activées" + détails (cf. Step 8) |
| `ok:added` (worker existait, projet ajouté à la liste) | Ajouter ligne "✅ Sauvegardes auto activées" + détails |
| `ok:already-registered` (projet déjà dans la liste, no-op) | Ajouter ligne "✅ Sauvegardes auto déjà actives pour ce projet" |
| `skipped:no-neon-key` (clé Neon API absente, mode quiet → on n'a pas pu prompter) | Ajouter ligne "⚠️ Sauvegardes auto pas activées : il manque ta clé Neon API. Lance `/start` pour la configurer, puis `/add-backup-db` pour activer les sauvegardes sur ce projet." |
| `skipped:cloudflare-missing` (pas de token CF) | Ajouter ligne "⚠️ Sauvegardes auto pas activées : Cloudflare pas configuré sur ta machine. Lance `/start` puis `/add-backup-db` quand tu seras prêt." |
| `error:*` | Ajouter ligne "⚠️ Sauvegardes auto pas activées (erreur technique). Tu peux retenter avec `/add-backup-db`." + ne pas bloquer le summary global |

**Ne JAMAIS bloquer le flow `/add-db`** sur un échec de l'activation des sauvegardes. La DB est en place, c'est le sujet principal - l'étape doit avoir tourné, mais son résultat (succès ou échec) ne doit pas crasher la skill.

### Step 7 - Self-check obligatoire

🛑 **Avant de passer au Step 8**, vérifie programmatiquement que l'étape 6 a bien produit son effet. C'est le filet de sécurité qui rattrape les cas où l'invocation de `add-backup-db` aurait été oubliée, mal exécutée, ou silencieusement échouée.

```bash
# Récupère le project ID Neon du projet courant (lu pendant le Step 1)
PROJECT_ID="<neon-project-id-du-projet>"

# Vérifie que ce project ID apparaît dans la config du worker mutualisé
if [ -f ~/.db-backup-worker/wrangler.toml ]; then
  if grep -q "\"$PROJECT_ID\"" ~/.db-backup-worker/wrangler.toml; then
    echo "OK:backup-registered"
  else
    echo "FAIL:backup-not-registered"
  fi
else
  echo "FAIL:worker-config-missing"
fi
```

**Interprétation** :

- `OK:backup-registered` → tout va bien, passer au Step 8.
- `FAIL:backup-not-registered` → l'étape 6 n'a pas réussi à enregistrer le projet. **Réinvoque** `add-backup-db --quiet` une fois de plus. Si ça échoue encore, capture le statut renvoyé (Step 6 table ci-dessus) et ajoute le warning correspondant au summary final.
- `FAIL:worker-config-missing` → soit le projet est le tout premier sur cette machine (auquel cas `add-backup-db` aurait dû créer le worker), soit le statut de l'étape 6 était `skipped:cloudflare-missing` ou `error:*`. Le warning dans le summary suffit, ne pas re-tenter en boucle.

L'objectif : on accepte qu'il existe des cas où le backup ne peut pas être activé (pas de clé Neon, pas de token Cloudflare), mais on n'accepte pas qu'on **oublie de l'activer** quand tous les ingrédients sont là.

---

## RGPD - Politique de confidentialité

Ajoute Neon au registre des sous-traitants RGPD du projet :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/update-privacy-policy.mjs" --add neon
```

Le helper est idempotent. Si la page `politique-de-confidentialite/page.tsx` existe (créée par `/bootstrap`), elle se met à jour automatiquement à partir du registre. Si la page n'existe pas (projet pré-bootstrap), seul le registre est créé - `/rgpd-audit` pourra générer la page rétroactivement.

---

## Step 8 - Summary

Tell the user:
- Neon database `<project-name>` is provisioned and connected (host : `<host>`)
- Drizzle ORM est wiré sur le driver Neon serverless (edge-compatible)
- Le schéma est pushé et la connexion vérifiée
- `DATABASE_URL` est dans `.env` local et sur Vercel (production / preview / development)
- Commandes : `pnpm db:push` pour pousser des changements de schema, `pnpm db:studio` pour browser les données
- Free tier Neon : 0.5 Go storage/projet, 100 CU-hours/mois, scale-to-zero automatique
- **Ligne sauvegardes** (selon le statut capturé au Step 6) :
  - Si actives : *"✅ Sauvegardes auto activées - une nouvelle toutes les 2 semaines, on garde les 2 dernières + 3 historiques étalées sur les 9 derniers mois."*
  - Si pas activables : voir tableau Step 6

Si des warnings ont été remontés par le script (`NEON_QUOTA_NEAR_LIMIT`, `NEON_PROJECT_NAME_CONFLICT`, etc.), mentionne-les ici.
