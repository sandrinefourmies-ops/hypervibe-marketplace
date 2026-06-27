<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-backup-db
description: Add automated Neon database backups to the current project. Deploys a shared Cloudflare Worker (one per account, reused across projects) that creates point-in-time Neon branch snapshots every 2 weeks. Retention - rolling (2 latest) + aging checkpoints every 3 months (kept up to 9 months). Uses only 1 Cloudflare cron slot regardless of how many databases are backed up. Auto-invoked silently at the end of /add-db when --quiet flag is passed; can also be called standalone.
---


## Modes d'invocation

- **Mode interactif (par défaut)** : l'user a appelé `/add-backup-db` directement. Tu affiches la checklist détaillée et chaque `↳ … ✅`. Tu finis par le summary complet (Step 9).
- **Mode `quiet`** : appelé silencieusement par `/add-db` (ou autre caller) en fin de flow. Tu **n'affiches rien** d'autre qu'**une seule ligne de statut finale** destinée au caller, qui doit être l'une de ces valeurs exactes :
  - `STATUS:ok:created` - le worker `db-backup` a été créé pour la 1ère fois sur le compte CF, et ce projet est enregistré comme premier target
  - `STATUS:ok:added` - le worker existait déjà, ce projet a été ajouté à `BACKUP_TARGETS`
  - `STATUS:ok:already-registered` - le projet était déjà enregistré, no-op
  - `STATUS:skipped:no-neon-key` - `NEON_API_KEY` introuvable (ni env, ni rc) → on n'a pas pu prompter en quiet mode
  - `STATUS:skipped:cloudflare-missing` - token Cloudflare absent ou non authentifié
  - `STATUS:skipped:no-db` - la DB Neon n'est pas branchée dans ce projet (db_ok=false)
  - `STATUS:error:<short-reason>` - toute autre erreur, avec une raison courte

  Pas de checklist, pas de `↳ …`, pas de prompts. Aucun output utilisateur. Le caller utilise le statut pour décider quoi afficher dans son summary global.

Détecter le mode : si `$ARGUMENTS` contient `--quiet` (ou si l'invocation passe `quiet=true`), passer en mode quiet et appliquer les règles ci-dessus à chaque step.


## ⚠️ Avant tout appel à `wrangler` (à faire AVANT toute autre commande wrangler de cette skill)

```bash
eval "$(node "${CLAUDE_SKILL_DIR}/../../scripts/wrangler-env-init.mjs")"
```

Cette ligne charge `CLOUDFLARE_API_TOKEN` depuis User scope (registry Windows / shell rc Mac/Linux) si pas dans `process.env`, et ajoute le pnpm bin au PATH (pour les bash sessions où `pnpm setup` n'a pas encore propagé). Sans ça, `wrangler` échoue avec "command not found" sur Mac (Spotlight), ou peut utiliser un compte Cloudflare différent de celui que l'utilisateur attend.


# Add Backup DB - Automated Neon database backups

Tu ajoutes des backups automatiques pour la base de données Neon du projet courant. Tu parles en français à l'utilisateur.

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---

## Architecture

```
Cloudflare Worker "db-backup" (cron : 1er et 15 du mois, 3h UTC)
  └─ Pour chaque projet enregistré :
       └─ Neon API → créer un branch snapshot + nettoyer les anciens
```

**Un seul Worker partagé** pour tous les projets. Chaque appel à `add-backup-db` inscrit le projet courant dans la liste des cibles. Un seul slot cron Cloudflare consommé, quel que soit le nombre de projets.

### Politique de rétention (par projet)

| Type | Quand un nouveau est créé | Supprimé quand | Branches max |
|---|---|---|---|
| Rolling | À chaque run (toutes les ~2 semaines) | On ne garde que les 2 plus récentes | 2 |
| Aging | Quand le plus récent aging a > 3 mois | Quand il dépasse 9 mois | 3 (en régime) |

**Total : 5 branches Neon max par projet** (sur 20 du free tier).

En régime permanent, les 3 branches aging couvrent les tranches 0-3 mois, 3-6 mois et 6-9 mois. La plus vieille (9 mois) est supprimée quand une nouvelle est créée.

### Emplacement du Worker

Le Worker vit dans `$HOME/.db-backup-worker/` (en dehors de tout repo, car il est partagé entre projets). Contient : `wrangler.toml` + `index.js`.

---

## Step 1 - Prérequis

Invoke `_setup-wrangler` pour s'assurer que Wrangler est installé et authentifié.

Invoke `_check-deps db` pour vérifier qu'une **vraie** base Neon cloud est branchée :

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" db)
db_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).db.ok)")
```

Le helper gère les heuristiques (rejet des defaults T3 localhost, `placeholder`, absence de `drizzle.config`...). Ne PAS re-implémenter ces checks inline.

Si `db_ok = false` :
- **Mode quiet** : émettre `STATUS:skipped:no-db` et exit. Aucun message à l'user.
- **Mode interactif** : abort avec ce message :

> Ce projet n'a pas encore de vraie base de données branchée (juste un réglage par défaut qui n'est connecté à rien). Dis-moi **"ajoute une base de données"** et je m'en occupe, ensuite on mettra en place les sauvegardes automatiques.

**Vérifie aussi le token Cloudflare** :
```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" cloudflare)
cf_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).cloudflare.ok)")
```

Si `cf_ok = false` :
- **Mode quiet** : émettre `STATUS:skipped:cloudflare-missing` et exit.
- **Mode interactif** : abort avec un message demandant à l'user de relancer `/start` pour configurer Cloudflare.

---

## Step 2 - Identifier le projet Neon

Lister les projets via l'**API REST Neon** (clé `NEON.api_key` du coffre-fort) et matcher avec le projet courant (en comparant le nom ou le host dans `DATABASE_URL`) :

```bash
NTOK=$(node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" get NEON api_key)
curl -s -H "Authorization: Bearer $NTOK" "https://console.neon.tech/api/v2/projects?limit=400"
```
(Pattern `_get-secret` pour `NTOK` : RC 2/3 → unlock ; RC 4 → ajouter `NEON` au coffre.)

Matcher le host de `DATABASE_URL` (`ep-xxx...`) avec un projet de la liste (via `GET /projects/{id}/connection_uri` ou en comparant les endpoints). En dernier recours, demander le Neon project ID à l'utilisateur (visible sur https://console.neon.tech → projet → Settings).

Stocker : `NEON_PROJECT_ID` et `PROJECT_NAME` (nom court du projet, ex: `hypervibe`).

---

## Step 3 - Vérifier si le Worker db-backup existe déjà

```bash
test -f "$HOME/.db-backup-worker/wrangler.toml" && echo "exists" || echo "new"
```

### Si "exists" → Branch A (ajouter un target)

1. Lire `$HOME/.db-backup-worker/wrangler.toml`
2. Extraire la valeur de `BACKUP_TARGETS` (JSON array dans `[vars]`)
3. Vérifier que le projet courant n'est pas déjà enregistré (par `projectId`)
4. Si déjà enregistré :
   - **Mode quiet** : émettre `STATUS:ok:already-registered` et exit.
   - **Mode interactif** : entrer dans le **flow de modification de périodicité** ci-dessous (Step 3.bis).
5. Ajouter `{"name":"<PROJECT_NAME>","projectId":"<NEON_PROJECT_ID>"}` au tableau
6. Écrire le `wrangler.toml` mis à jour (seule la ligne `BACKUP_TARGETS` change)
7. Redéployer :
   ```bash
   cd "$HOME/.db-backup-worker" && wrangler deploy
   ```
8. **Mode quiet** : émettre `STATUS:ok:added` et exit (skip Steps 8 et 9). **Mode interactif** : skip to Step 8.

### Si "new" → Branch B (première installation)

Continue au Step 4.

---

## Step 3.bis - Modifier la périodicité (mode interactif uniquement, projet déjà backupé)

Le projet est déjà enregistré pour les sauvegardes. Lui proposer de **modifier la fréquence** plutôt que de juste skipper.

### 3.bis.a - Lire la cadence actuelle

Dans le `wrangler.toml`, extraire la valeur de `crons = [...]`. Convertir l'expression cron en label humain :

| Cron expression | Label affiché à l'user |
|---|---|
| `0 3 * * *` | Tous les jours (à 3h UTC) |
| `0 3 * * 1` | Toutes les semaines (lundi 3h UTC) |
| `0 3 1,15 * *` | Toutes les 2 semaines (1er et 15 du mois) |
| `0 3 1 * *` | Tous les mois (1er du mois) |
| Autre | Custom : afficher l'expression brute |

### 3.bis.b - Demander à l'user

Afficher exactement (en remplaçant `<CURRENT>` par le label) :

> ## 📦 Ce projet est déjà sauvegardé
>
> Cadence actuelle des sauvegardes : **<CURRENT>**.
>
> Tu veux la **modifier** ?
>
> 1. ⏰ **Tous les jours** - protection maximale, rotation rapide
> 2. 🗓️ **Toutes les semaines** - bon compromis pour un projet actif
> 3. 🔄 **Toutes les 2 semaines** *(défaut Hypervibe)* - économique pour la plupart des projets
> 4. 📅 **Tous les mois** - projets à faible activité
> 5. ❌ **Ne rien changer** - garder la cadence actuelle
>
> ⚠️ **Important** : la cadence est **partagée entre tous tes projets** sauvegardés (un seul Worker mutualisé pour économiser les places Cloudflare). Changer ici affectera TOUS tes projets de backups.

### 3.bis.c - Traiter le choix

- **Choix 5** (ne rien changer) : afficher *"OK, je ne touche à rien. Tes sauvegardes continuent au rythme actuel ✅"*. Skip to Step 8.
- **Choix 1-4** : si la valeur correspond déjà à la cadence actuelle, dire *"C'est déjà la cadence en place, rien à changer ✅"* et skip to Step 8. Sinon :
  1. Mapper le choix vers l'expression cron correspondante (table 3.bis.a)
  2. Mettre à jour la ligne `crons = [...]` du `wrangler.toml` (seule cette ligne change)
  3. Redéployer :
     ```bash
     cd "$HOME/.db-backup-worker" && wrangler deploy
     ```
  4. Vérifier que le nouveau trigger est bien déclaré :
     ```bash
     cd "$HOME/.db-backup-worker" && wrangler triggers list
     ```
  5. Afficher : *"✅ Cadence mise à jour : sauvegardes désormais **<NEW_LABEL>**. Effectif sur tous tes projets de backups."*
- Skip to Step 8 (résumé final).

---

## Step 4 - Obtenir la clé API Neon (première fois uniquement)

### 4.a - Lire depuis l'env d'abord

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/_read-user-env.mjs" NEON_API_KEY
```

Si la commande renvoie une valeur non-vide, l'utiliser directement comme `NEON_API_KEY` et passer au Step 5. (Sur cette machine, la clé est généralement déjà sauvegardée par `/start`.)

### 4.b - Sinon, prompt user (rare)

#### En mode `quiet`
Émettre `STATUS:skipped:no-neon-key` et exit. **Ne pas prompter** - ce serait gênant en plein milieu de `/add-db`. Le caller lira ce statut et affichera l'avertissement dans son summary.

#### En mode interactif
Dire à l'utilisateur :

> Pour que les backups fonctionnent automatiquement, j'ai besoin d'une clé API Neon.
>
> 1. Va sur **https://console.neon.tech/app/settings/api-keys**
> 2. Clique **Create new API key**
> 3. Nom : `claude-code` (ou ce que tu veux)
> 4. Copie la clé et colle-la ici
>
> (La clé donne accès à tous tes projets Neon par défaut, c'est parfait pour backuper plusieurs projets avec la même clé.)

Attendre la clé. La ranger dans le **coffre-fort** (réutilisable pour tous les projets) - fenêtre à saisie masquée, la valeur ne transite pas par Claude :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/vault/launch.mjs" add --name NEON --service Neon --fields api_key:secret
```

Stocker : item `NEON`, champ `api_key`. (`_read-user-env.mjs NEON_API_KEY` la relira ensuite automatiquement.) Si le coffre n'est pas encore en place, lance d'abord `_add-keyring`.

---

## Step 5 - Obtenir le Cloudflare account ID

```bash
wrangler whoami 2>&1
```

Extraire l'account ID de la sortie. Stocker : `CF_ACCOUNT_ID`.

---

## Step 6 - Scaffolder et déployer le Worker

1. Créer le dossier :

```bash
mkdir -p "$HOME/.db-backup-worker"
```

2. Copier le code du Worker depuis le plugin :

```bash
cp "${CLAUDE_SKILL_DIR}/../../scripts/db-backup-worker.js" "$HOME/.db-backup-worker/index.js"
```

3. Créer `$HOME/.db-backup-worker/wrangler.toml` avec ce contenu :

```toml
name = "db-backup"
main = "index.js"
compatibility_date = "2024-01-01"
account_id = "<CF_ACCOUNT_ID>"

[triggers]
crons = ["0 3 1,15 * *"]

[vars]
BACKUP_TARGETS = '[{"name":"<PROJECT_NAME>","projectId":"<NEON_PROJECT_ID>"}]'
```

Remplacer les placeholders par les vraies valeurs.

4. Déployer :

```bash
cd "$HOME/.db-backup-worker" && wrangler deploy
```

5. Uploader le secret Neon API key :

```bash
cd "$HOME/.db-backup-worker" && printf '%s' "<NEON_API_KEY>" | wrangler secret put NEON_API_KEY
```

⚠️ Utiliser `printf '%s'` et non `echo` (echo ajoute un `\n` qui corrompt la clé).

---

## Step 7 - Vérifier le déploiement

```bash
cd "$HOME/.db-backup-worker" && wrangler deployments list
```

Vérifier aussi le cron trigger :

```bash
cd "$HOME/.db-backup-worker" && wrangler triggers list
```

**Mode quiet** : émettre `STATUS:ok:created` (worker créé pour la 1ère fois) et exit (skip Steps 8 et 9, le caller s'occupe du reste).

---

## Step 8 - Update CLAUDE.md

Invoke `_update-claude-md` with:
- `custom`:
  - heading: `## Backups`
  - body:
    ```
    Backups automatiques de la base Neon via Cloudflare Worker (`db-backup`).
    - **Schedule** : 1er et 15 du mois à 3h UTC (~toutes les 2 semaines)
    - **Rétention** : 2 rolling (dernières 2 semaines) + 3 aging (checkpoints ~3 mois, gardés 9 mois max)
    - **Branches Neon** : 5 max par projet (sur 20 du free tier)
    - **Config Worker** : `~/.db-backup-worker/wrangler.toml`
    - **Logs** : `cd ~/.db-backup-worker && wrangler tail`
    - **Ajouter un autre projet** : relancer `/add-backup-db` depuis ce projet
    ```

---

## Step 9 - Summary

> ## ✅ Backups activées
>
> Ta base **<PROJECT_NAME>** (`<NEON_PROJECT_ID>`) est maintenant backupée automatiquement.
>
> | | |
> |---|---|
> | **Calendrier** | 1er et 15 du mois à 3h UTC |
> | **Rolling** | 2 backups récentes (0 et ~2 semaines) |
> | **Checkpoints** | Un nouveau tous les ~3 mois, gardé 9 mois |
> | **Branches Neon** | 5 max sur les 20 du free tier |
>
> **Commandes utiles :**
> - Voir les logs en live : `cd ~/.db-backup-worker && wrangler tail`
> - Déclencher manuellement : `cd ~/.db-backup-worker && wrangler dev --test-scheduled`
> - Voir les branches Neon : dashboard Neon ou `/backup-db status` (à venir)
> - Ajouter un autre projet : relance `/add-backup-db` dans un autre projet
> - Désactiver les backups : `cd ~/.db-backup-worker && wrangler delete`
