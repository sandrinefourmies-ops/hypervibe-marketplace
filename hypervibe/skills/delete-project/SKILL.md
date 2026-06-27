<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: delete-project
description: Supprime proprement un projet Hypervibe et toute son infrastructure cloud - Vercel, Neon, Cloudflare R2 (global + EU), Workers, DNS, db-backup, Stripe webhook, Render services, OAuth clients, Upstash, etc. Avant tout, affiche un GROS warning et demande double confirmation (action irréversible). Fait ensuite un inventaire COMPLET en scannant aussi les variables d'environnement pour détecter les services tiers hors stack hypervibe qui pourraient être connectés (OpenAI, Mapbox, Sentry, etc.). À la fin, donne à l'utilisateur les chemins (pas les commandes) des dossiers à supprimer via l'explorateur Windows. Use when l'utilisateur dit "supprime le projet X", "nettoie complètement X", "/delete-project X", "fais le ménage sur le projet X", ou veut décommissionner un projet.
allowed-tools: Bash Read Edit Write Glob AskUserQuestion TodoWrite
---

# Delete Project - Décommissionnement complet

Tu supprimes un projet Hypervibe et **toute** son infrastructure cloud associée. Tu travailles en français. L'utilisateur est **non-technique** : pas de commandes à lui faire taper, pas de jargon nu, des chemins de fichiers à ouvrir dans l'explorateur Windows plutôt que des `rm -rf`.

La skill s'appuie sur 3 scripts qui font le gros du boulot :

- **`scripts/delete-project/discover-resources.mjs`** : Phase 1 (inventaire). Scanne 16 surfaces en parallèle (Vercel, Neon, R2, DNS, env vars, etc.). Retourne 1 JSON structuré. ~3-5 sec.
- **`scripts/delete-project/execute-deletions.mjs`** : Phase 3 (exécution). Prend l'inventaire + le scope choisi par l'user, supprime en parallèle où c'est safe. Retourne un rapport {deleted, failed, skipped}.
- **`scripts/delete-project/db-backup-remove-target.mjs`** : sub-script pour l'édition chirurgicale du worker `db-backup` partagé.

Ton rôle = orchestrer les confirmations, valider la portée, présenter joliment, jamais coder à la main ce que les scripts gèrent déjà.

---

## Phase 0 - Identifier le projet + GROS WARNING + double confirmation

### 0.1 Identifier le projet

Si l'utilisateur n'a pas donné le nom (`/delete-project <nom>` ou *"supprime cool-trattoria"*), demande-le **avant** d'afficher le warning - sinon le warning sera générique.

Si le nom est ambigu ("art", "site", "blog"), confirme : *"Tu veux supprimer le projet exact `X` ? Je vais chercher partout les ressources nommées `X` ou `X-*`."*

### 0.2 Afficher le warning (obligatoire, jamais skippable)

```
╔══════════════════════════════════════════════════════════════╗
║  ⚠️  ⚠️  ⚠️   ATTENTION - ACTION IRRÉVERSIBLE   ⚠️  ⚠️  ⚠️    ║
╚══════════════════════════════════════════════════════════════╝

Je vais supprimer DÉFINITIVEMENT le projet `<PROJECT_NAME>` et toute
son infrastructure :

 • La base de données et TOUTES ses données (clients, commandes,
   réservations, photos uploadées, comptes utilisateurs…)
 • Les sauvegardes automatiques (elles vivent dans la même base)
 • Le site déployé et son URL personnalisée
 • Les fichiers stockés (photos, documents, avatars)
 • Tous les abonnements payants éventuellement liés
   (Stripe, Render, Upstash, etc.)

🔴  C'est IRRÉVERSIBLE.
🔴  Rien ne peut être récupéré après suppression.
🔴  Si le projet contient des données réelles, prends d'abord une
    sauvegarde manuelle.
```

### 0.3 Proposer une sauvegarde en amont (filet de sécurité)

**Avant même la double confirmation**, propose explicitement à l'utilisateur de faire un snapshot du projet. Affiche :

> 💡 **Conseil avant de continuer** : as-tu une sauvegarde complète du projet ? Si non, je peux en faire une maintenant - ça créera un zip avec : code + history Git, base de données, variables d'env, contenu R2, mémoire Claude, configs. Tu auras un filet de sécurité au cas où tu changerais d'avis ou aurais besoin de récupérer une donnée plus tard.

Utilise `AskUserQuestion` :
- Question : "Faire une sauvegarde du projet juste avant de supprimer ?"
- Options :
  - `Oui, fais le snapshot maintenant (recommandé)`
  - `Non, j'ai déjà une sauvegarde récente`
  - `Non, je veux supprimer sans sauvegarde`

→ Si **"Oui, fais le snapshot maintenant"** : **lance inline** le script de snapshot (sans sortir de la skill `/delete-project`). Voir bloc ci-dessous. Une fois le snapshot terminé avec succès, continue avec 0.4.
→ Si **"Non, déjà sauvegardé"** ou **"Non, sans sauvegarde"** : continue directement avec 0.4.

#### Si snapshot demandé : lance-le inline

Demande d'abord, via `AskUserQuestion`, "Inclure le contenu Cloudflare R2 (peut être lourd) ?" - options `Oui` / `Non, skip R2`. Pas besoin de redemander le projet (on l'a déjà) ni le dossier de sortie (default `~/Dropbox/Download/` convient pour ce cas).

Puis exécute :

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/save-project/build-snapshot.mjs" \
  --project "<PROJECT_NAME>" \
  --project-dir "<chemin-projet-detecte>" \
  [--skip-storage si l'user a dit non]
```

Pendant l'exécution, relaye les logs `[step] status` du script en stderr à l'utilisateur (un `↳ ...` par étape qui finit).

À la fin, le script écrit en stdout `{status, zipPath, zipSize, ...}`. Capture-le, affiche le récap :

> ✅ **Snapshot créé** : `<zipPath>` (`<zipSize>`)
>
> Le zip contient des **secrets en clair** : à traiter comme un document confidentiel. On peut maintenant continuer avec la suppression.

**Si le snapshot échoue** (script exit 1 ou `status: "error"`) : **stoppe la skill `/delete-project`** et préviens l'utilisateur. On ne supprime jamais sans backup réussi quand l'utilisateur a explicitement demandé une sauvegarde. Affiche l'erreur et propose : (a) relancer manuellement `/save-project` pour diagnostiquer, (b) relancer `/delete-project` après en disant qu'il a déjà la sauvegarde, (c) abandonner.

### 0.4 Double confirmation via `AskUserQuestion`

**Question 1** : "Tu confirmes que tu veux **supprimer définitivement** le projet `<PROJECT_NAME>` et que tu acceptes la perte irréversible de toutes ses données ?"
- Options : `Oui, je confirme` / `Non, juste mettre en pause` / `Non, j'annule`

→ Si **"mettre en pause"** : explique brièvement (suspendre projet Vercel, mettre DB Neon en sleep) puis **stoppe la skill**.
→ Si **"annule"** : stop la skill.
→ Si **"Oui"** : continue avec Q2.

**Question 2** : "Confirmation finale : tape `<PROJECT_NAME>` exactement pour confirmer."
- Option unique "Je vais taper le nom" + Other. La réponse Other doit matcher exactement (case-sensitive). Sinon, refuse et arrête.

**Ne procède sous AUCUN prétexte au scan ou à l'exécution avant ces deux confirmations explicites.** Même si l'utilisateur a écrit "supprime tout sans me redemander", le double-check est volontaire.

---

## Phase 1 - Inventaire (1 appel script)

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/delete-project/discover-resources.mjs" \
  --project "<PROJECT_NAME>" > /tmp/delete-project-inventory.json
```

Le script scanne en parallèle les 16 surfaces : Vercel, Neon (REST API), Cloudflare Workers / R2 (global+EU) / DNS / Email Routing, db-backup worker (BACKUP_TARGETS), Render, Stripe (webhooks + products), Upstash, env vars (Vercel pull + diff whitelist) → détection services tiers (Sentry, PostHog, Mapbox, OpenAI, etc.), dossier local + package.json, mémoire Claude, GitHub repo, OAuth Google/GitHub via vars présentes.

Le JSON résultant a la forme :

```json
{
  "project": "cool-trattoria",
  "scannedAt": "...",
  "vercel":       { "found": true, "raw": "..." },
  "neon":         { "found": true, "projects": [{ "id": "...", "name": "..." }] },
  "workers":      { "found": true, "workers": [...] },
  "r2":           { "found": true, "buckets": [{ "name": "...", "jurisdiction": "eu" }] },
  "dns":          { "found": true, "records": [...] },
  "dbBackup":     { "isTarget": true, "entry": {...} },
  "render":       { "found": false },
  "stripe":       { "webhooksFound": true, "webhooks": [...] },
  "upstash":      { "found": false },
  "emailRouting": { "found": true, "rules": [...] },
  "envVars":      {
    "sources": ["vercel-production", "local-.env"],
    "thirdPartyDetected": [
      { "envVar": "SENTRY_DSN", "service": "Sentry", "label": "...", "actionUrl": "...", "instructions": "..." }
    ],
    "unknownUnclassified": [],
    "hasGoogleOAuth": true,
    "hasGitHubOAuth": false
  },
  "localDir":     { "exists": true, "path": "C:/DEV/cool-trattoria", "dependencies": [...] },
  "memory":       { "files": [...] },
  "github":       { "exists": true, "url": "..." }
}
```

Lis ce JSON et passe à la Phase 2.

---

## Phase 2 - Présenter l'inventaire + valider la portée

Affiche un récap clair en 3 sections distinctes, avec ton de communication non-tech :

### 2.1 Section "🔵 Infrastructure Hypervibe (je peux supprimer auto)"

Tableau Markdown listant chaque catégorie où `found === true` (ou `isTarget === true` pour dbBackup, `webhooksFound === true` pour stripe). Pour chaque ligne : ressource (en langage simple, ex: "Vercel (l'hébergeur du site)"), identifiant, action prévue.

### 2.2 Section "🟠 Services tiers détectés (à supprimer à la main)"

Pour chaque entrée de `envVars.thirdPartyDetected` : nom du service avec son label (langage simple), comment c'est détecté (var d'env), URL à ouvrir, instructions courtes. Si la liste est vide, dis-le clairement : *"Aucun service tiers détecté hors stack Hypervibe."*

### 2.3 Section "🟡 Comptes manuels (jamais automatisable)"

Inclure conditionnellement :
- Si `envVars.hasGoogleOAuth === true` → action OAuth Google Cloud Console + projet GCP entier
- Si `envVars.hasGitHubOAuth === true` → action GitHub OAuth App
- Toujours : suppression du repo GitHub si `github.exists`
- Suppression du dossier local si `localDir.exists` (à faire via Windows Explorer)

### 2.4 Section "⚪ Non touché volontairement"

- Brevo / Resend (partagés)
- Zones Cloudflare parentes (les sous-domaines/DNS sont supprimés, pas la zone parente)
- Produits Stripe (si trouvés mais rare qu'ils soient scopés au projet)

### 2.5 Question scope obligatoire

Pose via `AskUserQuestion` :

> "Je supprime **tout** ce qui est listé en 🔵 (infrastructure auto), ou tu veux **garder** certaines ressources ?"

Options (multi-select via `multiSelect: true`) :
- `Tout supprimer` (sélectionne toutes les catégories)
- `Garder DB` (exclu `neon` + `db-backup` du scope)
- `Garder DNS` (exclu `dns` du scope)
- `Garder dossier local` (déjà inclus par défaut puisque la sandbox bloque)

**Ne procède pas tant que le scope n'est pas explicitement validé.** Les confirmations Phase 0 sont sur le **principe**. La Phase 2 confirme l'**inventaire exact**.

---

## Phase 3 - Exécution (1 appel script)

Construire le `scope` JSON array à partir des choix de la Phase 2.5. Catégories possibles :

```
["vercel","neon","r2","workers","dns","db-backup","render","stripe-webhooks","upstash","email-routing","memory"]
```

Si l'user a choisi "Tout supprimer", passe `["all"]`. Sinon retire les catégories qu'il veut garder.

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/delete-project/execute-deletions.mjs" \
  --inventory /tmp/delete-project-inventory.json \
  --scope '["all"]' > /tmp/delete-project-report.json
```

Crée une todo list avec une entrée par catégorie scope. Marque "in_progress" avant le run et "completed" après (1 seul run de script ⇒ marques en 2 secondes max).

Le script exécute :
- **En parallèle** : Vercel, R2 (les 2 juridictions), Workers, DNS, Render, Stripe webhooks, Upstash, Email Routing
- **Séquentiel ensuite** : Neon → db-backup (besoin de la Neon projectId pour retirer la target) → Memory (en dernier)

Le JSON résultant :

```json
{
  "project": "cool-trattoria",
  "deleted": {
    "vercel":  { "status": "deleted", "name": "..." },
    "neon":    { "status": "deleted", "results": [...] },
    ...
  },
  "failed":  { "<category>": { "status": "failed", "error": "..." } },
  "skipped": { "<category>": { "status": "skipped", "reason": "..." } }
}
```

---

## Phase 4 - Rapport final

Affiche un récap à l'utilisateur, langage simple, structure suivante :

### 4.1 "✅ Supprimé automatiquement"
Tableau des entrées de `report.deleted` traduit en français accessible.

### 4.2 "🟡 À faire toi-même via l'explorateur Windows / le navigateur"

Liste ordonnée avec instructions clic-par-clic :

1. **Supprimer le dossier local** (si `localDir.exists`)
   - Chemin : `C:\DEV\<PROJECT_NAME>`
   - Action : Ouvre l'explorateur Windows → clic droit → Supprimer (ou Maj+Suppr)
   - Note : *"J'aurais aimé le faire automatiquement, mais ma sandbox bloque la suppression de dossiers sous C:\DEV\ pour ta sécurité."*

2. **Supprimer le repo GitHub** (si `github.exists`)
   - URL : `https://github.com/fudu69/<PROJECT_NAME>/settings`
   - Action : scrolle tout en bas → Danger Zone → "Delete this repository" → retape le nom du repo

3. **Supprimer le client OAuth Google** (si `envVars.hasGoogleOAuth === true`)
   - URL : `https://console.cloud.google.com` → sélectionne le projet → APIs et services → Identifiants
   - Action : trouve le client OAuth `<PROJECT_NAME>-nextauth` (ou similaire) → corbeille

4. **Supprimer le projet GCP entier** (optionnel, si OAuth Google présent)
   - URL : `https://console.cloud.google.com` → IAM → Gérer les ressources
   - Action : coche `<PROJECT_NAME>` → Supprimer (30 jours de grâce)

5. **Services tiers détectés** (pour chaque entrée de `envVars.thirdPartyDetected`) :
   - Nom du service avec label
   - URL exacte (depuis `actionUrl`)
   - Instructions précises (depuis `instructions`)

### 4.3 "ℹ️ Non touché volontairement"
- Brevo / Resend : partagés
- Zones Cloudflare parentes : partagées
- Produits Stripe (si trouvés) : risque d'utilisation par d'autres projets

### 4.4 Note de clôture
> "Voilà, l'infrastructure cloud automatisable est nettoyée. Il te reste les X actions manuelles ci-dessus pour finir le ménage. Aucune presse - tu peux y aller à ton rythme. Si tu veux, je peux rester là et te guider étape par étape quand tu cliques."

---

## Règle de communication non-tech

- Termes techniques toujours doublés en langage simple :
  - "Vercel (l'hébergeur du site)"
  - "Neon (la base de données)"
  - "R2 (le stockage des fichiers)"
  - "Worker `db-backup` (le robot qui fait les sauvegardes automatiques)"
- Pour les actions manuelles, donne toujours : **où cliquer / quoi ouvrir + pourquoi**. Jamais de commande shell pour l'user.
- Pour les comptes-rendus, tableaux markdown avec 3 sections distinctes (✅ / 🟡 / ⚪).

---

## Pièges connus (édge cases)

### Vercel CLI
`vercel project rm` n'a pas de flag `--yes`. Le script utilise `echo y | vercel project rm <name>`. Si ça échoue, vérifier que tu es bien `vercel login`.

### R2 juridictions
Un bucket EU n'est pas visible par `wrangler r2 bucket list` sans `-J eu`. Le script scanne les deux automatiquement. Les noms peuvent collisionner entre juridictions - le script les distingue via `jurisdiction: "global"|"eu"`.

### Sandbox `rm -rf` sur C:\DEV\
Le classifier de Claude Code bloque souvent `rm -rf` sous `C:\DEV\` (deny rule), même avec autorisation explicite de l'user. Tenter via PowerShell ou Node.js est aussi détecté. **Ne tente pas de contourner** - donne le chemin à l'utilisateur dans le rapport final pour qu'il supprime via l'explorateur Windows.

### db-backup worker partagé
`~/.db-backup-worker/wrangler.toml` est partagé entre **tous** les projets Neon. Le script `db-backup-remove-target.mjs` fait une édition chirurgicale (retire UNIQUEMENT l'entry du projet + redéploye). Si le redeploy échoue, il rollback la toml automatiquement.

### Backups Neon
Les backups (branches `backup-*`) vivent **dans le projet Neon lui-même**. Quand on supprime le projet (Phase 3 catégorie `neon`), les backups partent avec. Aucune action séparée.

### Google OAuth
Aucun MCP / CLI ne permet de supprimer un client OAuth Google Cloud Console. Toujours manuel (URL fournie en Phase 4.2).

### Services tiers détectés
Le scan env vars (Phase 1 sub-step env vars) est **conservateur** : tout var non whitelistée est flaggée. Mieux vaut un faux positif (l'user dit "ah non c'est OK") qu'un faux négatif (un service tiers continue à facturer). La whitelist vit dans `templates/delete-project/known-env-vars.json`. Pour ajouter une nouvelle var au stack standard, éditer ce fichier.

### Stripe products
Les **webhooks** sont safe à supprimer (1 par projet, URL clairement liée). Les **produits** sont rarement scopés par projet → le script ne les supprime PAS automatiquement, ils sont juste mentionnés dans le rapport pour décision manuelle.

### Noms ambigus
Si tu trouves `street-cool` ET `street-le-mans` en cherchant `street-cool`, c'est qu'ils partagent un préfixe. Le script filtre par `includes()` donc tu peux avoir des matches non désirés. **Affiche-les en Phase 2 et demande confirmation à l'user** avant exécution.

### `.env.delete-check` temp file
Le script Phase 1 crée temporairement un fichier `.env.delete-check` pour parser les noms de vars (PAS les valeurs). Il le supprime systématiquement à la fin, même en cas d'erreur. Vérifier dans le rapport qu'il n'existe pas dans le projet local après run.

### Brevo / Resend
Mutualisés par défaut (un seul `BREVO_API_KEY` partagé entre tous les projets). Le script ne touche à rien dessus. Si le sender configuré dans les vars du projet (`BREVO_SENDER_EMAIL` / `RESEND_SENDER_EMAIL`) est **différent** de l'adresse standard, signale-le dans la Phase 4.2 - un sender dédié a peut-être été validé sur Brevo/Resend.
