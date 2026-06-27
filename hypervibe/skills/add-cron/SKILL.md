<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-cron
description: Add a scheduled task (CRON) to an existing Next.js project. Creates a protected /api/cron/<task-name> route and picks the right clock - Cloudflare Worker (precise timing, 5 free slots) or GitHub Action (best-effort timing, unlimited) - based on what the cron does. When CF slots are exhausted, falls back transparently to a shared Cloudflare dispatcher (one slot for unlimited tasks). Can be called by /bootstrap, by /add-automation, or standalone.
argument-hint: "[description of what the cron should do]"
---


## ⚠️ Avant tout appel à `wrangler` (à faire AVANT toute autre commande wrangler de cette skill)

```bash
eval "$(node "${CLAUDE_SKILL_DIR}/../../scripts/wrangler-env-init.mjs")"
```

Cette ligne charge `CLOUDFLARE_API_TOKEN` depuis User scope (registry Windows / shell rc Mac/Linux) si pas dans `process.env`, et ajoute le pnpm bin au PATH (pour les bash sessions où `pnpm setup` n'a pas encore propagé). Sans ça, `wrangler` échoue avec "command not found" sur Mac (Spotlight), ou peut utiliser un compte Cloudflare différent de celui que l'utilisateur attend.


# Add Cron - Scheduled tasks (auto-routing entre 3 horloges)

Tu ajoutes une tâche planifiée au projet Next.js courant. Tu **décides toi-même** de la meilleure horloge en fonction de la nature de la tâche et de la place disponible. Tu ne demandes RIEN à l'user sur ce choix - tu fais, puis tu expliques en 1 phrase ce que tu as fait dans le résumé final. Tu parles en français à l'utilisateur.

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

## Public non-tech : règles de langage

Les utilisateurs de ce plugin peuvent être non-techniques. Dans TOUT ce que tu affiches à l'user :

- **Zéro jargon gratuit**. Pas de "Worker", "Action", "workflow", "endpoint", "slot", "trigger", "cron expression", "bearer token", "repo", "yaml", "dispatcher" sans explication. Quand un terme technique est inévitable, mets-le entre parenthèses ou explique en une mini-phrase.
- **Parle en métier, pas en infra**. Dis *"une tâche planifiée"* plutôt que *"un cron"*, *"l'horloge Cloudflare"* / *"l'horloge GitHub"* / *"l'horloge mutualisée"* plutôt que *"CF Worker"* / *"GitHub Action"* / *"dispatcher"*, *"ton site"* plutôt que *"ton endpoint Next.js"*, *"tes clés"* plutôt que *"tes env vars"*.
- **Ne propose JAMAIS de commandes à taper**. L'user n'ouvre pas de terminal. Quand une action est possible (supprimer, tester, voir les logs, modifier l'horaire), propose-la en langage naturel - *"dis-moi 'supprime la tâche X' et je m'en occupe"*, *"tu veux que je la lance tout de suite pour tester ?"*. Claude exécute, l'user ne tape pas.
- **Évite les anglicismes tech** (*"skippé"*, *"overkill"*, *"fallback"*, *"deploy"*) dans les blocs user-facing. Internes seulement.

---

## Architecture (identique pour les 3 horloges)

```
Horloge → fetch() → Vercel /api/cron/<task-name> (protégé par CRON_SECRET)
```

La logique métier vit toujours dans Next.js (`/api/cron/<task-name>/route.ts`), protégée par un bearer `CRON_SECRET`. L'horloge ne fait que ping l'endpoint à l'heure voulue. Ce qui change entre les options, c'est uniquement **qui appuie sur le bouton**.

## Les 3 options

### 1. Cloudflare Worker dédié (précis, 1 slot)
Worker Cloudflare créé spécifiquement pour cette tâche. Précis à la seconde, isolé, observable individuellement. Consomme 1 des 5 slots gratuits du compte Cloudflare.

### 2. Cloudflare dispatcher mutualisé (précis, 0 slot supplémentaire)
Un seul Worker partagé entre tous les projets de l'user. Tourne chaque minute et déclenche les tâches dont l'horaire matche. **Vit dans `~/.cron-dispatcher/`**, hors de tout repo. Précision : à la minute près. Coût : 1 slot total pour N tâches sur N projets. Idéal quand les 5 slots Cloudflare sont déjà saturés.

### 3. GitHub Action (best-effort, illimité)
Workflow YAML dans le repo GitHub du projet. Gratuit illimité. **Délais possibles 30-60 min** en période de charge. Idéal pour rapports/digests/cleanups où le timing exact n'a aucun impact.

---

## Préflight - coffre-fort ouvert

Si cette skill utilise un Worker Cloudflare, elle lit le token Cloudflare du coffre-fort → d'abord, s'assurer qu'il est déverrouillé (suivre **`_ensure-vault`**) : `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" status` → si `locked`/`expired`, lancer `launch.mjs unlock` ; si le coffre n'existe pas, déléguer à `_add-keyring`. (Inutile si le cron part en GitHub Action, qui n'utilise pas Cloudflare.)

---

## Step 0 - Préflight (inventaire Cloudflare + sanity check)

### 0.a - Inventaire des slots Cloudflare (obligatoire)

**⚠️ NE JAMAIS INFÉRER l'état des slots Cloudflare de mémoire.** Le compte CF de l'utilisateur héberge typiquement des workers de plusieurs projets - ta mémoire du projet courant ne te donne qu'une vue partielle. La SEULE source de vérité est le script ci-dessous.

Lance-le tout de suite, AVANT toute discovery, AVANT toute estimation orale du nombre de slots libres :

```bash
eval "$(node "${CLAUDE_SKILL_DIR}/../../scripts/wrangler-env-init.mjs")"
node "${CLAUDE_SKILL_DIR}/../../scripts/count-cf-cron-slots.mjs"
```

Parse le JSON et mémorise - ces variables seront réutilisées en Step 4 (inférence d'horloge) :
- `CF_USED` - nombre de cron triggers actifs sur le compte (somme des schedules par worker)
- `CF_FREE` - slots libres dans le free tier (5 − `CF_USED`)
- `PER_WORKER` - détail par worker (utile si l'user demande qui occupe quoi)
- `ACCOUNT_ID` - pour les commandes wrangler suivantes

**Si le script renvoie `{"error":"..."}`** : Cloudflare n'est pas configuré. Suggérer `/start` pour configurer Cloudflare, puis abort. Si l'user veut quand même un cron sans Cloudflare, la décision Step 4 forcera `CHOICE=gh` automatiquement.

**Dès que tu communiques sur les slots à l'user (dans le résumé final ou un message d'avertissement), TOUJOURS référencer les chiffres réels du script.** Exemples :
- ✅ *"Tu as 4 cron triggers utilisés sur 5 (free tier Cloudflare). Il te reste 1 slot."*
- 🔴 *"Tu as quelques slots libres je pense"* ← INTERDIT.

⚠️ **Note sur les Email Workers** : un worker qui n'a aucun cron trigger (par exemple un Email Worker déclenché par Cloudflare Email Routing) apparaît dans `PER_WORKER` avec `schedules: 0` et ne consomme **AUCUN** slot cron. C'est normal. Ne pas le compter comme un slot occupé.

### 0.b - Sanity check (le besoin est-il bien un cron ?)

Vérifie brièvement que le besoin de l'utilisateur est bien un cron :

**Bon candidat :**
- Tâches périodiques qui tournent dans une fonction Vercel (max 60s, stateless)
- Schedules quotidiens, horaires, ou toutes-les-N-minutes
- Pas besoin d'état persistant en mémoire entre les runs

**Mauvais candidat (→ suggère `/add-automation` à la place) :**
- Process long (> 60s)
- Listeners continus (WebSocket, queue consumers)
- Besoin de state in-memory persistant

Si aucun red flag, continue silencieusement.

---

## Step 1 - Récupérer la description du cron

Si l'utilisateur a passé une description en argument (`$ARGUMENTS` non vide), utilise-la directement. **N'interroge pas.**

Sinon, demande :

> À quoi va servir cette tâche planifiée ?
>
> Décris en une phrase ce qu'elle doit faire, ex :
> - *"envoyer un rapport SEO hebdomadaire par email"*
> - *"réinitialiser les quotas utilisateur à minuit"*
> - *"synchroniser les contacts Brevo toutes les heures"*
> - *"nettoyer les fichiers temporaires chaque nuit"*

Capture la réponse dans `TASK_DESCRIPTION`.

---

## Step 2 - Prerequisites projet

Invoke `_detect-project-root` pour récupérer `PROJECT_NAME`, `WEB_DIR`, `IS_NEXTJS`, `IS_MONOREPO`. Abort si `IS_NEXTJS=no`.

---

## Step 3 - Demander le schedule

> Quand veux-tu que cette tâche s'exécute ?
>
> Dis-le avec tes mots, par exemple : *"tous les jours à 9h"*, *"chaque lundi matin"*, *"toutes les heures"*, *"le 1er du mois à minuit"*.

Convertis en expression cron 5-champs **UTC** (le user pense en heure locale, à toi de convertir). Stocke dans `CRON_EXPR` et garde la version en français dans `CRON_HUMAN`.

```
Bash: date -u +%H
# Si tu as besoin de convertir une heure locale en UTC
```

Demande aussi :

> Donne un nom court pour cette tâche, pour qu'on la reconnaisse facilement plus tard. Par exemple : `rapport-hebdo`, `sync-clients`, `nettoyage`.

Stocke dans `TASK_NAME` (kebab-case ASCII).

---

## Step 4 - Inférer l'horloge optimale (silencieusement)

**Tu ne demandes rien à l'user.** Tu décides selon ces règles :

### 4.a - Détecter les "bindings spéciaux"

Si la description mentionne explicitement un besoin Cloudflare R2 / KV / D1 / Durable Object isolé, ou si la tâche doit accéder à un secret qui ne doit PAS être partagé entre projets, alors elle ne peut **pas** aller dans le dispatcher mutualisé. Stocke `NEEDS_DEDICATED_CF=true`. Sinon `false`.

### 4.b - Inférer la nature de la tâche

Analyse `TASK_DESCRIPTION` + `CRON_EXPR` :

**Signaux "timing critique" → préférer Cloudflare** :
- Fréquence > 1×/h (`*/N * * * *`, `0 * * * *`)
- Mots-clés : "minuit pile", "à l'heure exacte", "reset", "real-time", "notification user", "refresh cache", "limit reset", "début/fin de journée", "synchroniser en temps réel"
- Impact user direct si dérive

**Signaux "best-effort" → préférer GitHub** :
- Fréquence ≤ 1/jour (hebdo, mensuel, quotidien non-critique)
- Mots-clés : "rapport", "digest", "newsletter", "backup", "cleanup", "nettoyage", "récapitulatif", "archive"
- Aucune conséquence visible si retard de 30 min

Si signaux mixtes : la **fréquence gagne**. Si vrai doute : default GitHub.

Stocke `PREFER=cf` ou `PREFER=gh`.

### 4.c - Slots Cloudflare disponibles

Réutilise les variables déjà calculées en **Step 0.a** : `ACCOUNT_ID`, `CF_USED`, `CF_FREE`, `PER_WORKER`. Pas besoin de relancer le script - on a déjà cette info depuis le tout début du flow.

Si Step 0.a a renvoyé une erreur (Cloudflare non configuré), on a déjà aborté à ce moment-là - on n'arrive donc jamais ici dans ce cas.

### 4.d - Vérifier si le dispatcher mutualisé existe déjà

```bash
test -f "$HOME/.cron-dispatcher/wrangler.toml" && echo "exists" || echo "new"
```

Stocke `DISPATCHER_EXISTS=true|false`.

### 4.e - Décision finale

Applique cette table de décision (silencieusement, sans interroger l'user) :

| Cas | `PREFER` | `NEEDS_DEDICATED_CF` | `CF_FREE` | `DISPATCHER_EXISTS` | → Décision (`CHOICE`) |
|---|---|---|---|---|---|
| 1 | `gh` | * | * | * | `gh` |
| 2 | `cf` | true | ≥1 | * | `cf-dedicated` |
| 3 | `cf` | true | 0 | * | `gh` (avec warning explicite dans le summary) |
| 4 | `cf` | false | ≥1 | false | `cf-dedicated` (préférer slot dédié quand on a la place) |
| 5 | `cf` | false | ≥2 | true | `cf-dispatcher` (le dispatcher existe déjà, autant l'utiliser : zéro slot supp + cohérence avec les autres tasks) |
| 6 | `cf` | false | 1 | * | `cf-dispatcher` (garder le dernier slot pour un cas vraiment dédié) |
| 7 | `cf` | false | 0 | * | `cf-dispatcher` |

**Note sur Cas 5** : si le dispatcher existe ET que l'user a beaucoup de slots libres, on privilégie quand même le dispatcher pour mutualiser. Ça réduit la fragmentation.

Stocke `CHOICE` ∈ {`cf-dedicated`, `cf-dispatcher`, `gh`}.

Construis aussi `REASON` (1 phrase en français non-tech), à utiliser dans le summary final :
- `cf-dedicated` : *"je l'ai mise sur l'horloge Cloudflare précise (déclenchement à la seconde près) car <fréquence/criticité>"*
- `cf-dispatcher` : *"je l'ai mise sur ton horloge mutualisée Cloudflare (précise à la minute, partagée entre tous tes projets) car <raison>"*
- `gh` (Cas 1) : *"je l'ai mise sur l'horloge GitHub car c'est <type best-effort>, le timing exact n'a pas d'impact ici"*
- `gh` (Cas 3 forcé) : *"j'aurais préféré l'horloge Cloudflare précise car <raison>, mais tes 5 places Cloudflare sont prises ET cette tâche a besoin d'une place isolée. Je l'ai mise sur l'horloge GitHub. Inconvénient : retard possible de 30-60 min - concrètement <conséquence>"*

---

## Step 5 - Générer CRON_SECRET (si absent)

Check si `CRON_SECRET` existe déjà dans `.env` :
```bash
grep -q "^CRON_SECRET=" .env 2>/dev/null && echo "exists" || echo "missing"
```

### Si manquant
Invoke `_generate-secret` avec `format=hex`, `length=32`. Capture la valeur.

Invoke `_push-env-vars` avec :
- `CRON_SECRET=<valeur>`

### Si présent
Lis la valeur depuis `.env` pour les étapes suivantes.

---

## Step 6 - Implémenter selon `CHOICE`

### Si `CHOICE=cf-dedicated` → Cloudflare Worker dédié

#### Préflight : token Cloudflare valide ?

```bash
result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" cloudflare)
cf_ok=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).cloudflare.ok)")
```

Si `cf_ok = false` → bascule silencieusement vers `CHOICE=gh` et adapte `REASON` ("Cloudflare n'est pas configuré sur ta machine, je passe sur l'horloge GitHub à la place - relance `/start` si tu veux activer Cloudflare plus tard"). Continue plus bas dans la branche `gh`.

#### Install Wrangler + scaffold

Invoque `_setup-wrangler`. Puis :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/setup-cron-worker.mjs" \
  --task-name "<TASK_NAME>" \
  --cron-expr "<CRON_EXPR>" \
  --app-url "<NEXT_PUBLIC_APP_URL>" \
  --project-name "<PROJECT_NAME>"
```

Ajoute `--web-dir apps/web` si monorepo.

Upload du secret + deploy :
```bash
cd cron-workers/<TASK_NAME>
echo "<CRON_SECRET>" | wrangler secret put CRON_SECRET
wrangler deploy
cd ../..
```

### Si `CHOICE=cf-dispatcher` → Cloudflare dispatcher mutualisé

#### Préflight Cloudflare

Identique au cas dédié. Si Cloudflare pas dispo → bascule silencieusement vers `gh`.

#### Init du dispatcher si absent

Invoque `_setup-wrangler` puis :

```bash
# Récupérer l'account ID s'il n'est pas déjà dans ACCOUNT_ID
[ -z "$ACCOUNT_ID" ] && ACCOUNT_ID=$(curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/accounts" \
  | node -e "const d = JSON.parse(require('fs').readFileSync(0, 'utf8')); console.log(d.result?.[0]?.id || '');")

# Init si pas déjà là
node "${CLAUDE_SKILL_DIR}/../../scripts/setup-cron-dispatcher.mjs" \
  --init --cf-account-id "$ACCOUNT_ID"
```

Si l'init renvoie `action=created`, déploie le dispatcher pour la première fois :
```bash
cd "$HOME/.cron-dispatcher" && wrangler deploy && cd -
```

#### Ajouter la task

```bash
WEB_DIR_FLAG=""
[ "$IS_MONOREPO" = "yes" ] && WEB_DIR_FLAG="--web-dir apps/web"

result=$(node "${CLAUDE_SKILL_DIR}/../../scripts/setup-cron-dispatcher.mjs" \
  --add-task \
  --task-name "<TASK_NAME>" \
  --cron-expr "<CRON_EXPR>" \
  --app-url "<NEXT_PUBLIC_APP_URL>" \
  --project-name "<PROJECT_NAME>" \
  $WEB_DIR_FLAG)

SECRET_NAME=$(echo "$result" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).secretName)")
```

#### Pousser le secret du projet (si pas déjà là)

```bash
# Liste les secrets actuels du dispatcher
EXISTING=$(cd "$HOME/.cron-dispatcher" && wrangler secret list 2>/dev/null \
  | node -e "const d = JSON.parse(require('fs').readFileSync(0,'utf8') || '[]'); console.log(d.map(s => s.name).join(' '))" \
  || echo "")

# Si le secret de ce projet n'existe pas encore, l'uploader
if ! echo " $EXISTING " | grep -q " $SECRET_NAME "; then
  cd "$HOME/.cron-dispatcher" && printf '%s' "<CRON_SECRET>" | wrangler secret put "$SECRET_NAME"
  cd -
fi
```

#### Redéployer le dispatcher

```bash
cd "$HOME/.cron-dispatcher" && wrangler deploy && cd -
```

### Si `CHOICE=gh` → GitHub Action

#### 6a. Créer la route Next.js
Crée `<WEB_DIR>/src/app/api/cron/<TASK_NAME>/route.ts` (route protégée par `CRON_SECRET`) :

```ts
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const auth = req.headers.get("authorization");
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // YOUR CRON LOGIC HERE - described as: <TASK_DESCRIPTION>

  return NextResponse.json({ success: true, timestamp: new Date().toISOString() });
}

export async function GET(req: NextRequest) {
  return POST(req);
}
```

#### 6b. Vérifier le repo GitHub
```bash
gh repo view --json nameWithOwner -q .nameWithOwner
```
Si absent → abort, demander à l'user de pousser le projet sur GitHub d'abord.

#### 6c. Pousser les secrets GitHub
```bash
gh secret set CRON_SECRET --body "<CRON_SECRET>"
gh secret set CRON_APP_URL --body "<NEXT_PUBLIC_APP_URL>"
```

#### 6d. Créer le workflow du cron
Écris `.github/workflows/cron-<TASK_NAME>.yml` :

```yaml
name: Cron - <TASK_NAME>

on:
  schedule:
    - cron: "<CRON_EXPR>"
  workflow_dispatch:

jobs:
  trigger:
    runs-on: ubuntu-latest
    steps:
      - name: Ping /api/cron/<TASK_NAME>
        env:
          CRON_SECRET: ${{ secrets.CRON_SECRET }}
          CRON_APP_URL: ${{ secrets.CRON_APP_URL }}
        run: |
          curl -fsSL -X POST \
            -H "Authorization: Bearer $CRON_SECRET" \
            "$CRON_APP_URL/api/cron/<TASK_NAME>"
```

#### 6e. Créer le workflow keepalive (si absent)
Check `.github/workflows/keepalive.yml`. S'il n'existe pas, crée-le :

```yaml
name: Keepalive

on:
  schedule:
    - cron: "0 8 1 * *"
  workflow_dispatch:

jobs:
  keepalive:
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@v4
      - run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git commit --allow-empty -m "chore: keepalive"
          git push
```

#### 6f. Commit + push
```bash
git add .github/workflows/ <WEB_DIR>/src/app/api/cron/<TASK_NAME>/
git commit -m "feat: add scheduled task <TASK_NAME> via GitHub Action"
git push
```

---

## Step 7 - Update CLAUDE.md

Invoke `_update-claude-md` avec :
- `custom` heading: `## Cron`
- Body (adapter selon le type) :

Pour un cron **CF Worker dédié** :
```
- **<TASK_NAME>** (Cloudflare Worker dédié) - `<CRON_EXPR>` (<CRON_HUMAN>) → `cron-workers/<TASK_NAME>/` → appelle `/api/cron/<TASK_NAME>`
```

Pour un cron **CF dispatcher mutualisé** :
```
- **<TASK_NAME>** (dispatcher Cloudflare mutualisé) - `<CRON_EXPR>` (<CRON_HUMAN>) → `~/.cron-dispatcher/` (worker partagé entre projets) → appelle `/api/cron/<TASK_NAME>` avec secret `<SECRET_NAME>`
```

Pour un cron **GitHub Action** :
```
- **<TASK_NAME>** (GitHub Action) - `<CRON_EXPR>` (<CRON_HUMAN>) → `.github/workflows/cron-<TASK_NAME>.yml` → appelle `/api/cron/<TASK_NAME>`
```

Ajoute en intro de la section (créée une seule fois) :
```
Tâches planifiées. Une horloge ping l'endpoint `/api/cron/<name>` côté Next.js, protégé par `CRON_SECRET`. La logique métier vit dans Next.js. 3 horloges possibles :
- **Cloudflare Worker dédié** : timing à la seconde, 1 slot CF par tâche (5 max gratuits)
- **Cloudflare dispatcher mutualisé** (`~/.cron-dispatcher/`) : timing à la minute, 1 slot CF total pour N tâches sur N projets
- **GitHub Action** : best-effort (±30 min), illimité, keepalive mensuel auto pour éviter la désactivation après 60j
```

Et `env-vars` :
- `- \`CRON_SECRET\` - Bearer token used to authenticate cron clock against \`/api/cron/<name>\``

---

## Step 8 - Résumé final

Choisis le bon bloc selon `CHOICE`, en intégrant `REASON` en langage non-tech.

### Si `cf-dedicated`
> ## ✅ Ta tâche **<TASK_NAME>** est en place
>
> Elle se déclenchera **<CRON_HUMAN>**. <REASON>
>
> Pour l'instant elle ne fait rien de concret - j'ai préparé le fichier où tu vas écrire ce qu'elle doit faire (*<TASK_DESCRIPTION>*). Dis-moi ce qu'elle doit exécuter et je code la logique pour toi.
>
> Tu peux aussi me demander à tout moment :
> - *"lance la tâche tout de suite pour tester"*
> - *"montre-moi les derniers déclenchements"*
> - *"change l'horaire pour X"*
> - *"supprime cette tâche"*

### Si `cf-dispatcher`
> ## ✅ Ta tâche **<TASK_NAME>** est en place
>
> Elle se déclenchera **<CRON_HUMAN>**. <REASON>
>
> J'ai utilisé ton **horloge mutualisée Cloudflare** : un seul mécanisme partagé entre tous tes projets, qui consomme une seule place côté Cloudflare quel que soit le nombre de tâches. <Si premier appel : *"Je l'ai créée pour toi à cette occasion - elle vit hors de ton projet, dans un dossier dédié sur ton ordi, et survivra à tous tes futurs projets."*>
>
> Pour l'instant elle ne fait rien de concret - j'ai préparé le fichier où tu vas écrire ce qu'elle doit faire (*<TASK_DESCRIPTION>*). Dis-moi ce qu'elle doit exécuter et je code la logique pour toi.
>
> Tu peux aussi me demander à tout moment : *"lance la tâche tout de suite pour tester"*, *"montre-moi les derniers déclenchements"*, *"change l'horaire pour X"*, *"supprime cette tâche"*.

### Si `gh` (cas standard, REASON = best-effort)
> ## ✅ Ta tâche **<TASK_NAME>** est en place
>
> Elle se déclenchera **<CRON_HUMAN>**. <REASON>
>
> Petit rappel : GitHub peut avoir 30 à 60 min de retard, mais ce n'est pas un problème pour ce type de tâche. J'ai aussi ajouté (si pas déjà fait) une toute petite tâche invisible qui tourne une fois par mois pour empêcher GitHub de désactiver l'horloge si tu ne touches pas au projet pendant 60 jours.
>
> Pour l'instant elle ne fait rien de concret - j'ai préparé le fichier où tu vas écrire ce qu'elle doit faire (*<TASK_DESCRIPTION>*). Dis-moi ce qu'elle doit exécuter et je code la logique pour toi.
>
> Tu peux aussi me demander : *"lance la tâche tout de suite pour tester"*, *"montre-moi les derniers déclenchements"*, *"change l'horaire pour X"*, *"supprime cette tâche"*.

### Si `gh` (cas forcé Cas 3 ou Cloudflare indispo)
> ## ⚠️ Ta tâche **<TASK_NAME>** est en place - avec une nuance
>
> Elle se déclenchera **<CRON_HUMAN>** sur l'horloge GitHub. <REASON expliquant pourquoi pas Cloudflare>
>
> **À savoir** : GitHub peut avoir 30-60 min de retard. <Conséquence concrète selon la nature de la tâche, ex: *"si ça arrive 30 min plus tard, certains utilisateurs verront leur ancien quota pendant cette demi-heure"*>.
>
> **Si ce retard devient gênant**, tu peux me dire :
> - *"libère une place Cloudflare"* - je te liste tes tâches Cloudflare actuelles, tu choisis laquelle supprimer, on bascule celle-ci dessus
> - *"passe au plan Cloudflare payant"* - 5 $/mois pour 250 places au lieu de 5

---

## Override en langage naturel

Si **après** le résumé final l'user dit *"non plutôt Cloudflare"* / *"plutôt GitHub"* / *"mets-la dans le dispatcher"*, recommence à partir de Step 6 avec le `CHOICE` forcé. Pas avant - la décision automatique est le défaut.

Si l'user demande de **supprimer une tâche existante** : liste les tâches actuelles (Workers dédiés via `wrangler workers list` filtrés par préfixe `<projectname>-cron-`, tasks du dispatcher en lisant `~/.cron-dispatcher/wrangler.toml` TASKS, GitHub Actions via `.github/workflows/cron-*.yml`). Laisse-le choisir, supprime, reprends le flow si besoin.
