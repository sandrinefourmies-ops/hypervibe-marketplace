<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-automation
description: Add an automation to a Next.js project - scheduled task, background process, long-running worker, webhook handler isolated from the frontend, or heavy computation that exceeds Vercel function limits. Acts as a smart orchestrator: discovery phase to understand the user's actual need, then routes to the right architecture (simple cron via /add-cron, Cloudflare Worker for light/scheduled work, or Render Background Worker for heavy/24-7 processing). Optionally converts the project to Turborepo when needed.
---


## ⚠️ Avant tout appel à `wrangler` (à faire AVANT toute autre commande wrangler de cette skill)

```bash
eval "$(node "${CLAUDE_SKILL_DIR}/../../scripts/wrangler-env-init.mjs")"
```

Cette ligne charge `CLOUDFLARE_API_TOKEN` depuis User scope (registry Windows / shell rc Mac/Linux) si pas dans `process.env`, et ajoute le pnpm bin au PATH (pour les bash sessions où `pnpm setup` n'a pas encore propagé). Sans ça, `wrangler` échoue avec "command not found" sur Mac (Spotlight), ou peut utiliser un compte Cloudflare différent de celui que l'utilisateur attend.


# Add Automation - Discovery & routing

You help the user add background processing capacity to their Next.js project. Tu parles en français à l'utilisateur.

This skill is **mostly orchestration**. Your job is:
1. Understand what the user actually wants
2. Decide on the right architecture (cron / Cloudflare Worker / Render Worker)
3. Invoke the right helper skills to do the actual work

You will rarely write code yourself in this skill - you delegate to:
- **`add-cron`** - for scheduled tasks that fit in a Vercel function (< 60s, no state, < 1×/min frequency)
- **`add-agent`** - for AI-driven processes (LLM that decides actions, uses tools, has memory). See routing rule below.
- **`_setup-wrangler`** - installs Wrangler CLI if missing
- **`_setup-render`** - ensures the Render API key is in the vault (Render via REST API, no CLI)
- **`_convert-to-turborepo`** - converts the project to a monorepo (idempotent)
- **`_create-cloudflare-worker`** - scaffolds and deploys a Cloudflare Worker in `apps/worker/`
- **`_create-render-worker`** - scaffolds a Render Background Worker in `apps/worker/`

### Routing rule: AI agents → `/add-agent`

Si pendant la discovery l'user décrit un processus qui :
- **Doit comprendre / interpréter / décider** quelque chose (pas juste exécuter du code prédéfini)
- Mentionne explicitement **agent IA, LLM, Claude, GPT, IA, intelligent, autonome**
- Veut **rédiger un texte personnalisé**, résumer du contenu, classifier des emails, prendre des décisions
- Utilise des verbes comme : *analyser, comprendre, résumer, décider, juger, rédiger, dialoguer, raisonner*

→ **Stop** la discovery `/add-automation`, propose explicitement à l'user de basculer sur `/add-agent` qui est conçu pour ce cas et pose des questions plus précises (modèle Claude, mémoire, plafond budgétaire, outils). Phrase type :

> Ce que tu décris, c'est un **agent IA** plus qu'une automatisation simple. J'ai une commande dédiée, `/add-agent`, qui est faite pour ça : elle te pose les bonnes questions (modèle Claude, mémoire entre exécutions, plafond budgétaire, outils dont l'agent a besoin) et scaffold un agent propre avec circuit breaker, tracking de coût et logs détaillés. Je passe la main à `/add-agent` ?

Si l'user dit oui → invoque `/add-agent` avec sa description en argument (`/add-agent "<description>"`). Si l'user dit non → continuer dans `/add-automation` comme un Worker classique (mais c'est probablement une erreur de leur part).

**Cas frontières** : un script qui appelle Claude une seule fois (sans tool use, sans boucle) au sein d'un cron simple - c'est plutôt `/add-cron` ou `/add-automation` léger, pas `/add-agent`. Le critère décisif d'`/add-agent` est : **boucle agentique** (tool use multi-tour) ou **autonomie** (l'agent décide de la suite).

---

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans tes messages utilisateur. **Jamais** les noms de skills internes préfixées `_` - décris en langage simple.

---


## Step 0 - Inventaire des slots Cloudflare (préflight obligatoire)

**⚠️ NE JAMAIS INFÉRER l'état des slots Cloudflare de mémoire.** Le compte CF de l'utilisateur héberge typiquement des workers de plusieurs projets - ta mémoire du projet courant ne te donne qu'une vue partielle. La SEULE source de vérité est le script ci-dessous.

Lance-le AVANT toute discovery, AVANT toute recommandation, AVANT toute estimation :

```bash
eval "$(node "${CLAUDE_SKILL_DIR}/../../scripts/wrangler-env-init.mjs")"
node "${CLAUDE_SKILL_DIR}/../../scripts/count-cf-cron-slots.mjs"
```

Parse le JSON et mémorise pour TOUTES les étapes suivantes :
- `CF_USED` - nombre de cron triggers actifs sur le compte (somme des schedules par worker)
- `CF_FREE` - slots libres dans le free tier (5 − `CF_USED`)
- `PER_WORKER` - détail par worker (utile si l'user demande qui occupe quoi)

**Si le script renvoie `{"error":"..."}`** : Cloudflare n'est pas configuré sur la machine de l'utilisateur. Ne pas inférer - soit retirer Cloudflare des options proposées en Step 3 (rester sur GitHub Action ou Render), soit suggérer `/start` pour configurer Cloudflare et reprendre.

**Quand tu présentes les options en Step 3, TOUJOURS référencer les chiffres réels du script.** Exemples :
- ✅ *"Tu as actuellement 4 cron triggers utilisés sur 5 (free tier Cloudflare). Il te reste 1 slot."*
- 🔴 *"Tu as quelques slots libres je pense"* ← INTERDIT.

⚠️ **Note sur les Email Workers** : un worker qui n'a aucun cron trigger (par exemple un Email Worker déclenché par Cloudflare Email Routing) apparaît dans `PER_WORKER` avec `schedules: 0` et ne consomme **AUCUN** slot cron. C'est normal. Ne pas le compter comme un slot occupé.

---

## Step 1 - Discovery (one open question)

Tell the user, in French:
> Avant de configurer quoi que ce soit, j'ai besoin de comprendre ce que tu veux faire.
>
> **Décris-moi ton besoin en quelques phrases** : à quoi va servir ce worker, à quel rythme il doit tourner, quelle est la nature du travail à faire, et tout ce qui te semble important.

Wait for the user's response. Read it carefully.

## Step 2 - Clarify (max 3 questions, only if needed)

Analyze the user's description against these dimensions:

| Dimension | Possible values | Why it matters |
|---|---|---|
| **Pattern d'exécution** | event-driven (webhook, API), scheduled (cron), continuous (24/7 polling/streaming) | Détermine cron vs worker |
| **Charge** | légère (< 60s, < 100MB RAM), lourde (CPU/RAM intensif, gros fichiers, IA générative, transcoding) | Détermine si Vercel function suffit ou s'il faut un worker dédié |
| **Fréquence** (si scheduled) | Quotidienne, horaire, sub-minute, irrégulier | Détermine la précision nécessaire |
| **État persistant** | Stateless, stateful (queue interne, mémoire entre runs, websocket persistant) | Stateful = forcément un worker, jamais un cron |

If the user's description **already covers all these dimensions clearly**, skip to Step 3.

If something is ambiguous, ask **at most 3 short, targeted questions**. Examples:
- *"Tu m'as dit 'envoyer une newsletter' - c'est combien d'emails par envoi à peu près ?"*
- *"Tu veux 'traiter des vidéos' - c'est quel volume et quelle longueur en moyenne ?"*
- *"Quand tu dis 'en permanence', c'est vraiment 24/7 ou juste pendant les heures ouvrées ?"*
- *"Le job a-t-il besoin de garder un état en mémoire entre les exécutions, ou chaque run est totalement indépendant ?"*

**Règle** : pas plus de 3 questions. Si après ça c'est encore flou, récap ce que tu as compris et demande à l'user de confirmer/corriger en une phrase.

## Step 3 - Decide and recommend

Based on what you've learned, choose ONE architecture using these heuristics:

### → Recommander `add-cron` si :
- Pattern = scheduled
- Charge = légère (estimation < 30s par run, sans IA générative lourde)
- Fréquence ≥ 1 minute
- État = stateless
- **Examples** : newsletter quotidienne, cleanup DB nocturne, sync API toutes les heures, génération d'un rapport hebdo
- Note : `add-cron` utilise un Cloudflare Worker comme déclencheur + un endpoint `/api/cron` sur Vercel. Pas de GitHub Actions.

### → Recommander **Cloudflare Worker** si :
- Pattern = event-driven (webhook, API publique) **OU** scheduled avec besoin de précision sub-minute
- Charge = légère (< 10ms CPU par requête, < 128MB RAM)
- Volume = important (jusqu'à 100k req/jour gratuites)
- Latence = critique (zéro cold start)
- **Examples** : webhook Telegram/Discord/Stripe, API publique, agent IA réactif léger, edge function avec géolocalisation, cron sub-minute

### → Recommander **Render Background Worker** si :
- Pattern = continuous (24/7 polling, queue consumer, websocket persistant)
- Charge = lourde (CPU/RAM intensif, dépasse les limites Cloudflare Worker)
- Durée = longue (un job peut tourner plusieurs minutes ou heures)
- État = stateful (mémoire entre runs, connexion DB persistante)
- **Examples** : transcoding vidéo, scraping massif, agent IA qui maintient un contexte long, processeur de queue Redis, bot Discord persistant
- ⚠️ Free tier sleeps après 15min d'inactivité → pas adapté à un service qui doit vraiment être réveillé en permanence

### Présenter la reco

Tell the user, in French, with explicit reasoning:

> ## 📋 Recommandation : **<choix>**
>
> Vu ton besoin (<résumé en 1 phrase>), je te recommande **<add-cron | Cloudflare Worker | Render Background Worker>** parce que :
>
> - <raison 1>
> - <raison 2>
> - <raison 3>
>
> <Si pertinent : pourquoi les autres options ne conviennent pas ici>
>
> ## ⚙️ Ce que je vais faire concrètement
>
> <if add-cron>
> Je vais lancer la skill `add-cron` qui va :
> 1. Créer une route protégée `/api/cron` dans ton app Next.js
> 2. Déployer un Cloudflare Worker léger avec un cron trigger qui appelle cette route au schedule défini
> 3. Tu n'auras qu'à éditer la route pour mettre ta logique métier
>
> Pas de monorepo nécessaire. Le Worker Cloudflare sert juste de déclencheur. Setup en ~5 minutes.
> </if>
>
> <if cloudflare>
> Je vais :
> 1. Installer Wrangler CLI (la CLI Cloudflare) si pas déjà fait
> 2. Convertir ton projet en monorepo Turborepo (le worker vivra dans `apps/worker/`)
> 3. Créer le worker avec `wrangler init` et configurer le code de base
> <if needs cron>4. Activer les CRON triggers natifs dans `wrangler.toml` au schedule `<expression>`</if>
> 5. Déployer le worker
>
> Setup en ~5-10 minutes selon les installs.
> </if>
>
> <if render>
> Je vais :
> 1. M'assurer que ta clé API Render est dans le coffre-fort (à générer sur dashboard.render.com si besoin) - Render est piloté via son API, pas de CLI à installer
> 2. Convertir ton projet en monorepo Turborepo (le worker vivra dans `apps/worker/`)
> 3. Créer le code du worker avec un template "long-running process"
> 4. Générer `render.yaml` et te guider pour créer le service via le dashboard Render
> <if needs cron>5. Configurer les exécutions planifiées via `add-cron` (Render free n'a pas de CRON natif)</if>
>
> Setup en ~10-15 minutes selon les installs et le déploiement Render.
> </if>
>
> Tu valides cette approche ? Si tu préfères une autre option, dis-moi laquelle et pourquoi.

**Wait for explicit user validation** before continuing.

If the user disagrees with the recommendation, listen to their reasoning. They may have constraints you didn't know about (cost, existing infrastructure, personal preference). Adjust the recommendation accordingly. If the user is convinced of an option that's clearly wrong for their use case, push back politely once, but ultimately respect their choice.

## Step 4 - Execute

### Branch A - User accepted `add-cron`

Invoke the **`add-cron`** skill. When it returns, skip to Step 5.

### Branch B - User accepted Cloudflare Worker

1. Invoke **`_setup-wrangler`** (idempotent - returns immediately if Wrangler is already installed and authenticated)
2. Invoke **`_convert-to-turborepo`** (idempotent - returns immediately if already a monorepo)
3. Invoke **`_create-cloudflare-worker`** with parameters:
   - `NEEDS_CRON=yes` if the user needs scheduled execution, otherwise `no`
   - `CRON_EXPRESSION=<5-field cron>` if `NEEDS_CRON=yes`
4. **No need to invoke `add-cron`** - Cloudflare handles CRON natively via `wrangler.toml` triggers, which `_create-cloudflare-worker` already configures.

### Branch C - User accepted Render Background Worker

1. Invoke **`_setup-render`** (idempotent - ensures `RENDER.api_key` is in the vault)
2. Invoke **`_convert-to-turborepo`** (idempotent)
3. Invoke **`_create-render-worker`**
4. **If the user needs scheduled execution** → invoke **`add-cron`** *after* the worker is up. Tell the user explicitly:
   > Render free tier ne supporte pas les CRON natifs. Pour les exécutions planifiées, je vais utiliser un Cloudflare Worker avec cron trigger (via `add-cron`) qui appellera un endpoint HTTP. Cet endpoint vit dans ton app Next.js (`apps/web/src/app/api/cron/route.ts`) - c'est lui qui doit ensuite déclencher du travail dans le worker, soit en publiant un message dans une queue partagée, soit en appelant directement une route HTTP du worker s'il en expose une.

## Step 5 - Update CLAUDE.md

Invoke `_update-claude-md` with:
- `custom`:
  - heading: `## Worker`
  - body:
    ```
    - **Rôle métier** : <résumé en 1-2 phrases de la description fournie en Step 1>
    - **Type** : <add-cron | Cloudflare Worker | Render Background Worker>
    - **Emplacement** : <`apps/web/src/app/api/cron/route.ts` | `apps/worker/`>
    - **Schedule** : <cron expression if applicable, sinon "event-driven" ou "continuous">
    - **Logique implantée** : <oui (implantée pendant /add-automation) | non (placeholder // TODO à compléter)>
    - **Dev local** : <`pnpm dev` | `pnpm --filter=worker dev`>
    - **Logs** : <`wrangler tail` (cron) | `pnpm --filter=worker tail` | dashboard Render>
    ```

If the project was just converted to a monorepo (Branch B or C), also invoke `_update-claude-md` with:
- `conventions`:
  - `- Monorepo: import shared code from \`@<PROJECT_NAME>/db\` (ou autres packages). Jamais de chemin relatif cross-app.`
  - `- Worker dev: \`pnpm dev --filter=worker\``

## Step 6 - Proposer d'implanter la logique métier maintenant

L'infra du worker est en place mais le code contient juste un `// TODO` vide. Proposer à l'utilisateur de l'implanter tout de suite ou plus tard :

> L'infra du worker tourne ✅ avec un placeholder vide (commentaire `// TODO`). Pour la logique métier, deux options :
>
> - **(a) Tu me la décris en détail maintenant et je l'implante** (15-30 min selon la complexité). Tu te retrouves avec un worker qui fait vraiment ce que tu veux, prêt à l'emploi.
> - **(b) Tu remplaces le `// TODO` toi-même au fur et à mesure**. L'infra reste en place, tu peux y revenir quand tu veux.

**Si l'utilisateur choisit (a)** :
- Reprendre la description du Step 1 (ce qu'il a dit que le worker devait faire).
- Demander si besoin des précisions techniques : sources de données, clés API externes nécessaires, format des messages/payloads, gestion d'erreurs, fréquence de polling, idempotence, etc. Une question à la fois si possible (évite les listes intimidantes).
- Une fois assez de contexte, **éditer le fichier worker** (`apps/worker/src/index.ts` pour CF/Render, ou `apps/web/src/app/api/cron/route.ts` pour cron) et remplacer le `// TODO` par la vraie logique. Inclure : gestion d'erreurs propre, logs informatifs, et si pertinent, persistance en DB (réutiliser `@<project>/db` si dispo).
- Si l'implantation nécessite des env vars supplémentaires (ex: clé API d'un service tiers), demander à l'utilisateur et les sauvegarder.
- Tester localement (lancer le worker en dev, déclencher manuellement la logique).
- Si l'implantation passe, mettre à jour la section "## Worker" du CLAUDE.md : `Logique implantée : oui`.

**Si l'utilisateur choisit (b)** :
- Laisser le `// TODO` tel quel.
- Mettre à jour la section "## Worker" du CLAUDE.md : `Logique implantée : non (placeholder // TODO à compléter)`.
- Rappeler dans le summary que l'utilisateur peut revenir plus tard et dire *"implante la logique du worker"* - Claude lira le rôle métier dans CLAUDE.md et reprendra la conversation.

## RGPD - Politique de confidentialité (uniquement si route Render)

Si la branche choisie au Step 4 est **Render Background Worker**, ajoute Render au registre des sous-traitants RGPD du projet :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/update-privacy-policy.mjs" --add render
```

Pourquoi conditionnel : Cloudflare Workers et GitHub Actions ne stockent pas de données utilisateur de façon persistante (exécution éphémère sans état). Render héberge un process long-running, qui de fait *peut* manipuler/cacher des données utilisateur - le déclarer comme sous-traitant est plus prudent.

Le helper est idempotent. Si la page `politique-de-confidentialite/page.tsx` existe (créée par `/bootstrap`), elle se met à jour automatiquement.

## Step 7 - Final summary

Tell the user, in French, a concise recap. Adapt based on the branch taken AND based on whether the logic was implanted in Step 6 :

> ## ✅ Worker en place
>
> **Architecture choisie** : <choix>
> **Setup réalisé** : <liste des actions principales : monorepo créé, worker déployé, etc.>

**Si la logique a été implantée en Step 6** :
> 🎯 **Logique métier implantée** - ton worker fait maintenant `<résumé en 1 phrase>`. Tu peux le tester localement avec `<commande dev>` ou consulter les logs avec `<commande logs>`.

**Si la logique a été reportée** :
> ### Prochaines étapes
>
> <if add-cron> Édite `apps/web/src/app/api/cron/route.ts` (ou `src/app/api/cron/route.ts` si pas de monorepo) et remplace le `// TODO` par ta logique métier. </if>
>
> <if cloudflare> Édite `apps/worker/src/index.ts` et implémente ta logique dans le handler `<scheduled | fetch>`. Redéploie avec `pnpm --filter=worker deploy`. </if>
>
> <if render> Édite `apps/worker/src/index.ts` et remplace la boucle `// TODO` par ta vraie logique. À chaque push sur `main`, Render redéploiera automatiquement le worker. </if>
>
> Tu peux aussi me redemander de l'implanter plus tard - je connais déjà le rôle métier prévu (noté dans `CLAUDE.md` → "Worker").

> Si tu changes d'avis sur l'architecture plus tard, relance simplement `/add-automation`.
