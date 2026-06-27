<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-agent
description: Scaffold an autonomous AI agent into the user's project. The agent runs on Render Background Worker, uses Anthropic Claude (Sonnet 4.6 by default) with prompt caching, has tools (http-fetch, send-email, db-query by default; more added based on the agent's job), optional Postgres KV memory, a daily/monthly cost circuit breaker (default 5 USD/jour, 50 USD/mois - kills runs over budget and emails the admin), and persists every invocation + every loop turn to Postgres for full traceability. Use this when the user wants an LLM-driven process that decides actions, uses tools, and optionally has memory - distinct from /add-automation which handles non-AI background processing. Discovery phase asks ~5 questions about the agent's job (goal, trigger, memory needs, model, budget) then runs setup-agent.mjs to scaffold and deploy. NOT for chatbots (real-time per-user UI agents) - those need a dedicated /add-chatbot skill (not yet built). Suitable for: cron-driven agents (digest emails, scheduled analysis), continuous background agents (email surveillance, monitoring), and on-demand agents (triggered manually from a dashboard).
allowed-tools: Bash, Read, Write, Edit, Glob, Grep
---


## ⚠️ Avant tout appel au script (à faire AVANT toute autre commande de cette skill)

```bash
# Détecter l'organisation racine du projet
node "${CLAUDE_SKILL_DIR}/../../scripts/wrangler-env-init.mjs" 2>/dev/null
```

(Pas indispensable pour add-agent strictement, mais pratique si on tombe sur un cas où Wrangler est nécessaire - typiquement non.)


# Add Agent - Scaffold un agent IA autonome

Tu aides l'utilisateur à mettre en place un agent IA dans son projet. Tu **parles français**, tu poses peu de questions (max 5 nécessaires), et tu fais le travail de scaffold + déploiement à sa place.

Le code déterministe (scaffold templates, install deps, push schema, etc.) est dans `scripts/setup-agent.mjs`. Cette SKILL :
1. Pose les questions de discovery
2. Self-heal la clé Anthropic si absente
3. Délègue à `_convert-to-turborepo` si le projet n'est pas en monorepo
4. Lance `setup-agent.mjs` avec les bons args
5. Communique le résultat + les actions manuelles restantes (Render Blueprint setup)

---

## Public non-tech : règles de langage

L'utilisateur peut être non-technique. Dans tout ce que tu affiches : **zéro jargon**, pas de commandes à taper, langage métier. Ne mentionne jamais les noms de skills internes préfixées `_`.

---

## Préflight - coffre-fort ouvert

Cette skill lit la clé Anthropic (et souvent Render/Cloudflare) du coffre-fort → d'abord, s'assurer qu'il est déverrouillé (suivre **`_ensure-vault`**) : `node "${CLAUDE_SKILL_DIR}/../../scripts/vault/vault.mjs" status` → si `locked`/`expired`, lancer `launch.mjs unlock` ; si le coffre n'existe pas, déléguer à `_add-keyring`.

---

## Step 0 - Détection rapide

Vérifier d'entrée que le terrain est OK avant de poser des questions.

### 0.a - Détecter le projet Next.js

Invoquer `_detect-project-root` pour récupérer `PROJECT_NAME`, `WEB_DIR`, `IS_NEXTJS`, `IS_MONOREPO`. Si `IS_NEXTJS=no` → expliquer à l'user qu'il faut un projet Next.js (lance `/bootstrap` d'abord).

### 0.b - Détecter si email est configuré

Le agent envoie des emails (failures, daily digests, etc.) - l'email DOIT être configuré sinon les notifications d'erreur ne partiront pas.

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" email
```

Si `email_ok = false` → arrêter et dire à l'user :

> Pour qu'un agent puisse t'envoyer des emails (alertes erreurs, plafond budgétaire dépassé, ses propres emails s'il en envoie) - j'ai besoin que tu aies configuré l'envoi d'emails sur ton projet. Lance `/add-email` d'abord, puis reviens ici. Ça prend ~3 min.

### 0.c - Détecter une DB Neon

L'agent persiste ses invocations + turns + memory en DB.

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/check-deps.mjs" db
```

Si `db_ok = false` → demander à l'user :

> Un agent stocke son historique d'exécutions et sa mémoire en base de données. Tu n'as pas encore de base configurée. Tu veux que je lance `/add-db` maintenant pour t'en mettre une en place avant de continuer ? *(prend 1 min)*

Si oui → invoquer `/add-db`, attendre, revenir ici. Si non → expliquer qu'on ne peut pas continuer sans DB et arrêter.

---

## Step 1 - Discovery (5 questions max, en langage clair)

Tu poses les questions une par une, en français simple. Les réponses servent à remplir les args de `setup-agent.mjs`.

Si l'user a déjà donné une description en argument de la commande (`/add-agent <description>`), saute la Q1 et infère le but depuis sa description.

### Q1 - Quel est le but de l'agent ?

> Décris-moi en une phrase ce que tu veux que ton agent fasse. Quelques exemples pour t'inspirer :
>
> - *"Chaque matin à 7h, lis mes flux RSS et envoie-moi un brief des articles importants par email"*
> - *"Surveille mes emails de support, et pour chaque email avec une question simple, propose-moi une réponse en draft"*
> - *"Une fois par semaine, agrège les stats Stripe + Vercel + Brevo et envoie-moi un dashboard"*
>
> Quel est le tien ?

→ Capture en `<USER_DESCRIPTION>`. Sert pour Q2 (inférence du déclencheur), pour le system prompt, et pour les outils additionnels.

### Q2 - Quand l'agent doit-il s'exécuter ? (déclencheur)

Inférer un défaut depuis la description, mais demander confirmation :

> D'après ce que tu décris, ton agent serait déclenché : **[INFER : "à heure fixe (cron)" / "en continu (surveille en permanence)" / "à la demande (tu cliques pour le lancer)"]**.
>
> 1. ⏰ **À heure fixe** - un cron (chaque matin 7h, chaque lundi…)
> 2. 🔄 **En continu** - l'agent tourne 24/7 et réagit aux events (emails entrants, webhooks)
> 3. 👤 **À la demande** - tu cliques un bouton "Lancer" depuis le dashboard pour le déclencher
>
> Lequel ? *(le scaffold va légèrement différer : pour le cron je vais te demander l'horaire, pour le continu il faut une source d'events, pour le manuel tu auras juste le bouton du dashboard.)*

→ Capture `--trigger` : `cron` | `continuous` | `manual`.

Si `cron` → poser une Q2.bis :

> À quel rythme ? *(en clair, je traduis en cron expression)*
>
> 1. Tous les jours à une heure fixe (ex: 7h)
> 2. Tous les lundis matin
> 3. Toutes les X heures
> 4. Autre - précise

→ Capture `AGENT_CRON_SCHEDULE` (ex: `0 7 * * *` pour 7h tous les jours).
→ Capture aussi `AGENT_CRON_PROMPT` : un prompt par défaut envoyé à l'agent à chaque tick (ex: `"Lis les flux RSS et envoie le brief du jour."`). Inférer depuis la description.

### Q3 - Mémoire entre exécutions ?

> Est-ce que ton agent doit **se souvenir** de choses entre ses exécutions ?
>
> 1. **Non, agent stateless** - il fait son job, oublie tout, recommence à zéro chaque fois *(le plus simple, pour des cas comme "résume mes RSS chaque matin")*
> 2. **Oui, mémoire structurée** - il retient des choses précises identifiées par une clé : *"à qui j'ai déjà répondu", "quel est le dernier article que j'ai résumé", des compteurs…* *(une table simple en base, gratuit)*
> 3. **Oui, mémoire sémantique** *(avancé)* - il peut se rappeler de souvenirs **par sens**, pas par clé : *"trouve les souvenirs liés à un thème", "cherche dans ma base de connaissance", RAG.* Utilise Cloudflare Workers AI pour calculer les embeddings - **aucune nouvelle clé à créer**, on réutilise ton token Cloudflare existant.

→ Capture `--memory` : `none` | `kv` | `pgvector`.

**Recommandation** : `kv` couvre 80% des cas. `pgvector` est utile si l'agent doit faire de la recherche sémantique sur des centaines/milliers de souvenirs. Si l'user hésite, suggère `kv` - il pourra toujours ajouter la mémoire vector plus tard via une seconde commande `/add-agent` sur le même nom.

### Q3.bis - Si pgvector : vérifier le scope Workers AI sur le token Cloudflare

(Cette sous-question ne se pose que si l'user choisit `pgvector` à la Q3.)

Le token Cloudflare créé par `/start` aujourd'hui inclut le scope `Workers AI:Read` (vérifié dans le checklist `/start`). MAIS pour les anciens users qui ont créé leur token avant cet ajout, le scope manque.

Le script `setup-agent.mjs` fait un **smoke test** automatique au début du Step `patchMemory` : un appel POST à l'endpoint embedding pour vérifier la scope. S'il échoue, le script fail avec un message clair :

> Cloudflare Workers AI smoke test failed. Your token probably lacks the 'Workers AI:Read' scope. Regenerate at https://dash.cloudflare.com/profile/api-tokens and ADD that scope.

Si tu (Claude) reçois cette erreur du script, dire à l'user :

> Ton token Cloudflare actuel ne permet pas d'utiliser Workers AI (qui sert pour la mémoire sémantique). Pas grave, c'est 30 secondes pour le mettre à jour :
>
> 1. Va sur **https://dash.cloudflare.com/profile/api-tokens**
> 2. Trouve ton token "Claude Code" (créé par `/start`) → clique **"Edit"**
> 3. Dans **Permissions**, clique **"+ Add more"** et ajoute : **Account · Workers AI · Read**
> 4. Clique **"Continue to summary"** → **"Save Token"**
> 5. Reviens ici et dis-moi "c'est fait" - je relance le scaffold

Pas besoin de regénérer le token entier (donc pas de re-paste à coller). Cloudflare permet d'éditer un token existant pour ajouter une scope.

### Q4 - Modèle Claude

Sonnet 4.6 par défaut. Demander seulement si l'user a un cas d'usage qui justifie d'autre :

> J'utilise Claude Sonnet 4.6 par défaut (équilibre coût/qualité optimal). Tu veux changer pour :
>
> - **Opus 4.7** - qualité max, 5× plus cher (justifié pour des tâches d'analyse complexe)
> - **Haiku 4.5** - 3× plus rapide et 3× moins cher (pour des agents simples qui appellent peu de tools)
> - **Garder Sonnet 4.6** *(défaut, recommandé)*

→ Capture `--model`. Mapper :
- "Sonnet 4.6" → `claude-sonnet-4-6`
- "Opus 4.7" → `claude-opus-4-7`
- "Haiku 4.5" → `claude-haiku-4-5-20251001`

### Q5 - Plafond budgétaire

Affichage clair :

> ⚠️ **Garde-fou budgétaire**
>
> Pour éviter qu'un agent qui boucle te coûte 200€ en une nuit, il y a un plafond automatique : si la conso dépasse le plafond, l'agent se met en pause auto et tu reçois un email.
>
> Plafonds par défaut :
> - **5 USD / jour**
> - **50 USD / mois**
>
> Tu veux les ajuster ?
>
> 1. **Garder les défauts** *(recommandé pour démarrer)*
> 2. Personnaliser

→ Capture `AGENT_DAILY_BUDGET_USD` et `AGENT_MONTHLY_BUDGET_USD` (par défaut `5` et `50`).

### Inférence du nom de l'agent

Pas de question - infère un slug kebab-case depuis la description. Ex :
- *"Résume mes RSS chaque matin"* → `rss-digest`
- *"Surveille mes emails de support"* → `support-email-watcher`
- *"Stats hebdo Stripe + Vercel"* → `weekly-stats-report`

Vérifier qu'aucun `apps/<slug>/` n'existe déjà - si oui, suffixer (`-2`, `-3`).

### Inférence du system prompt

Génère un system prompt clair en français + anglais en partant de la description. Format :

```
You are <NOM>, an autonomous agent. Your goal: <BUT>.
Triggers: <COMMENT_DECLENCHE>.
Tools at your disposal:
- <list>
Memory: <stateless|kv table>.
When done with a task, respond with a brief summary of what you did. If you can't accomplish the task, explain why in plain text.
```

---

## Step 2 - Self-heal Anthropic key

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/_read-user-env.mjs" ANTHROPIC_API_KEY
```

Si la commande renvoie un valeur qui commence par `sk-ant-`, OK, passer au Step 3.

Sinon, demander à l'user :

> Pour faire tourner l'agent il me faut une **clé API Anthropic**. C'est gratuit jusqu'à un certain volume, payant ensuite (mais le garde-fou budgétaire empêche les surprises).
>
> 1. Va sur **https://console.anthropic.com/settings/keys**
> 2. Clique **"Create Key"**, donne-lui un nom (ex: `Hypervibe`)
> 3. Copie la clé qui s'affiche (commence par `sk-ant-...`)
> 4. Colle-la-moi ici (je ne la stocke localement, jamais dans le repo)

Quand l'user colle la clé :
- Vérifier le format : `^sk-ant-` + 50+ chars
- La persister au User scope :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/_write-user-env.mjs" ANTHROPIC_API_KEY "<la_clé_collée>"
```

→ La clé est maintenant disponible pour cette session ET les futures.

---

## Step 3 - Vérifier le monorepo (et convertir si besoin)

L'agent vit dans `apps/<slug>/` - donc le projet doit être un Turborepo monorepo.

Si `IS_MONOREPO=no` (Step 0.a), invoquer `_convert-to-turborepo` :

> Pour faire vivre ton agent à côté de ton site Next.js, je dois transformer ton projet en **monorepo** (juste un nouveau dossier `apps/web/` qui contient ton site, et tu pourras avoir d'autres apps à côté). C'est sans risque et on revient en arrière si besoin.

Invoke skill: `_convert-to-turborepo` puis re-vérifier `IS_MONOREPO=yes` avant de continuer.

---

## Step 4 - S'assurer que la clé Render est au coffre

Render est piloté via son **API REST** (`api.render.com/v1`), pas de CLI à installer. Invoque `_setup-render` (vérifie/ajoute la clé `RENDER.api_key` dans le coffre, idempotent).

---

## Step 5 - Lancer le script setup-agent

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/setup-agent.mjs" \
  --name "<SLUG>" \
  --description "<USER_DESCRIPTION>" \
  --web-dir "<WEB_DIR>" \
  --trigger "<TRIGGER>" \
  --memory "<MEMORY_MODE>" \
  --model "<MODEL_ID>" \
  --system-prompt "<GENERATED_SYSTEM_PROMPT>"
```

Le script enchaîne 12 sous-étapes (preflight, anthropicKey, ensureMonorepo, scaffoldAgent, patchSystemPrompt, patchAgentName, patchTools, patchMemory, mergeSchema, installDeps, drizzlePush, handoff). Affiche le progrès à l'user via `↳ <action>` puis `✅`.

### Si succès → JSON sur stdout :

```json
{
  "success": true,
  "agentName": "<slug>",
  "agentDir": "apps/<slug>",
  "trigger": "cron",
  "memory": "kv",
  "model": "claude-sonnet-4-6",
  "schemaPatched": true,
  "warnings": [],
  "nextSteps": { ... }
}
```

Capturer ce JSON, l'utiliser pour le résumé final (Step 7).

### Si échec :

Lis l'erreur juste au-dessus du handoff banner. Diagnostique selon le step :
- `preflight` → mauvais args (slug invalide, dossier déjà existant) - fix puis relance
- `anthropicKey` → la clé n'a pas été persistée correctement, retour Step 2
- `ensureMonorepo` → le `_convert-to-turborepo` n'a pas tourné, retour Step 3
- `scaffoldAgent` / `patchXxx` → rare (problème filesystem), inspecter
- `mergeSchema` → conflit dans `src/server/db/schema.ts` (résoudre manuellement à la fin)
- `installDeps` → erreur pnpm/réseau (retry)
- `drizzlePush` → schema invalide ou pb DB (souvent récupérable)

---

## Step 6 - Proposer le dashboard

> ## 🎛️ Tu veux le dashboard pour suivre ton agent ?
>
> Sans dashboard, ton agent tourne en arrière-plan et tu vois ses logs sur Render - fonctionnel mais aveugle. **Avec dashboard**, tu as dans ton espace admin (`/admin/agents`) :
>
> - Liste de chaque exécution avec date, durée, coût
> - Détail tour-par-tour (chaque décision, chaque tool appelé) - utile pour debugger
> - Stats de coût agrégées (par jour, sur 30 jours)
> - Bouton **"Lancer maintenant"** avec un prompt custom - pratique pour tester
>
> ⚠️ Pré-requis : ton site doit avoir l'authentification admin configurée (`/add-auth` en mode admin). Sans ça, je peux pas installer le dashboard car les pages seraient publiques.
>
> Tu veux que je l'ajoute ? *(j'invoque `/add-agent-dashboard` qui s'occupe de tout)*

Si l'user dit oui :

1. Vérifier que `/add-auth` admin est en place (regarder `apps/web/src/server/auth.ts` pour `isAdmin` ou `adminProcedure`).
2. Si manquant → demander à l'user de lancer `/add-auth` (mode admin) d'abord.
3. Si présent → invoke `/add-agent-dashboard`. Cette skill est idempotente : si déjà installée, elle no-op.

Si l'user dit non :

> OK, ton agent tourne sans dashboard. Tu peux suivre les logs sur https://dashboard.render.com → ton service → Logs. Si tu changes d'avis plus tard, lance `/add-agent-dashboard` pour l'ajouter - ça marche avec tous tes agents existants.

---

## RGPD - Politique de confidentialité

Ajoute Anthropic et Render au registre des sous-traitants RGPD du projet :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/update-privacy-policy.mjs" --add anthropic --add render
```

Anthropic reçoit les prompts envoyés par l'agent (potentiellement des données utilisateur - varie selon l'agent). Render héberge le worker en arrière-plan. Le helper est idempotent.

Si la page `politique-de-confidentialite/page.tsx` existe (créée par `/bootstrap`), elle se met à jour automatiquement. Sinon, seul le registre est créé - `/rgpd-audit` pourra générer la page plus tard.

---

## Step 7 - Résumé final + actions manuelles Render

Depuis le JSON capturé en Step 5, afficher exactement :

> ## ✅ Ton agent **<NAME>** est scaffoldé
>
> 📁 Code : `apps/<NAME>/` *(15+ fichiers : loop, tools, memory, render config, …)*
> 🗃️ Tables DB créées dans Neon : `agent_invocations`, `agent_turns`, `agent_memory_kv`, `agent_trigger_queue`
> 🤖 Modèle : <MODEL_ID>
> ⏰ Déclencheur : <TRIGGER> *(+ cron expression si applicable)*
> 🧠 Mémoire : <kv | stateless>
> 💰 Plafonds : <DAILY> USD/jour, <MONTHLY> USD/mois
>
> ### Pour le mettre en ligne
>
> 1. **Commit + push** ce que je viens de scaffolder :
>    ```
>    git add . && git commit -m "feat(agent): scaffold <NAME> agent" && git push
>    ```
>
> 2. **Crée le service Render** *(action manuelle, ~2 min)* :
>    - Va sur **https://dashboard.render.com/blueprints**
>    - Clique **"New Blueprint Instance"**
>    - Sélectionne ton repo GitHub
>    - Render détecte automatiquement `apps/<NAME>/render.yaml`
>    - Renseigne les **environment variables** (liste ci-dessous)
>    - Clique **"Apply"**
>
> 3. **Variables d'environnement à renseigner sur Render** :
>    - `ANTHROPIC_API_KEY` - celle qu'on a configurée tout à l'heure
>    - `DATABASE_URL` - copie depuis ton `.env` du projet web
>    - `BREVO_API_KEY` + `BREVO_SENDER_EMAIL` + `BREVO_SENDER_NAME` *(ou Resend équivalents)*
>    - `ADMIN_EMAIL` - où arrivent les emails d'erreur de l'agent
>    - `AGENT_DAILY_BUDGET_USD=5` *(ou ce que tu as choisi)*
>    - `AGENT_MONTHLY_BUDGET_USD=50`
>    - {{IF cron}}`AGENT_CRON_SCHEDULE` - *(ex: `0 7 * * *`)*
>    - {{IF cron}}`AGENT_CRON_PROMPT` - le prompt envoyé à l'agent à chaque exécution
>
> ### Une fois en ligne
>
> - Les logs de l'agent apparaissent dans le dashboard Render → "Logs"
> - Tu reçois un email automatique en cas d'erreur ou de plafond atteint
> - Pour déclencher manuellement (sans dashboard custom) : insère une ligne dans la table `agent_trigger_queue` avec ton prompt → l'agent la lit dans les 5 s
>
> Quand tu as un projet de + grande envergure, dis-moi *"ajoute le dashboard de mon agent"* et je scaffolderai les pages de suivi (à venir dans la prochaine version du plugin).

---

## Conventions importantes

- **Anthropic key au User scope** : jamais dans le repo, jamais dans `.env` du projet. Persistée par `_write-user-env.mjs`. Render la reçoit via la dashboard.
- **Render = manuel pour la création du Blueprint** : pas d'API CLI fiable pour ça. La skill scaffold le code et explique les 2 min de clics restants.
- **Schema partagé** : les tables `agent_*` vivent dans la DB Neon principale, pas dans une DB séparée. Le worker a sa propre copie de `schema.ts` qui pointe vers les mêmes tables physiques.
- **Pas de chatbot** : si l'user décrit un truc temps-réel UI ("un chatbot sur mon site qui répond aux visiteurs"), explique que c'est un cas distinct nécessitant streaming + UI dédiée - pas le scope de `/add-agent` v1, propose `/add-automation` ou attendre la skill `/add-chatbot` future.
- **Coût zero par défaut tant qu'il ne tourne pas** : Render Background Worker est sur le plan starter (~7$/mois). Si l'user veut tester sans payer Render, l'agent peut tourner localement avec `pnpm dev` dans `apps/<name>/` - mais il faudra qu'il garde son terminal ouvert.

---

## Erreurs courantes

- **"L'agent ne se déclenche pas malgré le cron"** → vérifier `AGENT_CRON_SCHEDULE` est bien set sur Render dashboard (pas dans le yaml - sync:false). Vérifier aussi le format cron (5 champs : `m h dom mon dow`).
- **"L'email d'erreur n'arrive pas"** → vérifier `ADMIN_EMAIL` set sur Render + provider email (BREVO/RESEND) opérationnel. Tester avec une invocation qui fail volontairement.
- **"Le worker plante au boot avec ANTHROPIC_API_KEY missing"** → la var n'est pas remontée à Render. Re-vérifier dans le dashboard Render → service → Environment.
- **"db:push échoue avec une erreur de schema"** → conflit avec le schéma existant (table `agent_invocations` déjà présente avec autres colonnes ?). Inspecter le diff.
