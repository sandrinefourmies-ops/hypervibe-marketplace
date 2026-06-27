<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-agent-dashboard
description: Add a monitoring dashboard for AI agents into the project's admin area (/admin/agents). Lists all agents with their stats (cost, success/error counts, last run), shows invocation history per agent, drills into the turn-by-turn reasoning trace of any single invocation, and lets the admin trigger an agent run manually with a custom prompt. Idempotent - safe to re-run, will skip already-installed pages. Auto-invoked by /add-agent at the end if the user opts in. Can also be invoked standalone if the user skipped the dashboard at first or wants to add it after creating multiple agents. Requires admin auth (/add-auth in admin mode) and at least one agent already created (/add-agent first).
allowed-tools: Bash, Read, Write, Edit, Glob, Grep
---

# Add Agent Dashboard - Pages de monitoring pour tes agents IA

Tu installes les pages de dashboard qui permettent de **suivre, déboguer et déclencher** les agents IA du projet depuis l'espace admin du site.

Le code déterministe (copie de templates + patch de `root.ts`) est dans `scripts/setup-agent-dashboard.mjs`. Cette SKILL :
1. Vérifie les prérequis (admin auth + au moins un agent existant)
2. Lance le script
3. Affiche le résumé à l'user

---

## Public non-tech : règles de langage

Comme `/add-agent`, parle en français, zéro jargon. Ne mentionne jamais les noms de skills internes préfixées `_`.

---

## Step 0 - Prérequis

### 0.a - Admin auth

Le dashboard est sous `/admin/agents` et utilise `adminProcedure` côté tRPC. Donc l'app doit avoir l'auth admin configurée.

```bash
test -f apps/web/src/server/auth.ts && grep -q "isAdmin\|adminProcedure" apps/web/src/server/auth.ts && echo "ok" || echo "missing"
```

Si `missing` → arrêter et dire à l'user :

> Le dashboard de tes agents passe par ton **espace admin**. Il faut que tu aies configuré l'authentification admin sur ton site. Lance `/add-auth` (en mode admin) d'abord, puis reviens ici. C'est rapide.

### 0.b - Au moins un agent existant

Pas de dashboard pour zéro agent. Vérifier que les tables `agent_*` sont en DB (donc qu'au moins un `/add-agent` a tourné).

```bash
grep -q "agentInvocations" apps/web/src/server/db/schema.ts && echo "ok" || echo "missing"
```

Si `missing` → arrêter et dire :

> Pour avoir un dashboard d'agents, il faut au moins un agent existant. Lance `/add-agent` d'abord - ça crée l'agent + les tables nécessaires. Puis reviens ici pour le dashboard.

---

## Step 1 - Lancer le script

```bash
node "${CLAUDE_SKILL_DIR}/../../scripts/setup-agent-dashboard.mjs" --web-dir "<WEB_DIR>"
```

Le script enchaîne 5 sous-étapes : `preflight`, `copyPages` (copie les 4 pages dans `apps/web/src/app/admin/agents/`), `copyRouter` (copie le tRPC router dans `apps/web/src/server/api/routers/agent-dashboard.ts`), `registerRouter` (patch `root.ts` pour enregistrer le router), `handoff`.

**Si le script trouve des fichiers déjà en place** → il les laisse intact et continue (idempotent). Le résumé final indiquera quels fichiers étaient nouveaux vs déjà installés.

### Si succès → JSON sur stdout :

```json
{
  "success": true,
  "filesCopied": ["src/app/admin/agents/page.tsx", ...],
  "warnings": [],
  "routes": ["/admin/agents - ...", ...],
  "nextSteps": ["pnpm dev pour voir le dashboard"]
}
```

### Si échec :

- `preflight` → un prérequis manque (admin auth, schema). Reviens au Step 0.
- `copyPages` / `copyRouter` → conflit avec un fichier existant → manuel.
- `registerRouter` → impossible de localiser `createTRPCRouter({...})` dans `root.ts` → demander à l'user d'ajouter `agentDashboard: agentDashboardRouter,` à la main et lui donner la ligne exacte.

---

## Step 2 - Résumé final

Depuis le JSON :

> ## ✅ Dashboard de tes agents installé
>
> 📊 **Pages ajoutées** :
> - `/admin/agents` - liste de tous tes agents avec leurs stats *(coût total, exécutions réussies / échouées, dernière exécution)*
> - `/admin/agents/<nom>` - détail d'un agent + bouton **"Lancer maintenant"** + 50 dernières exécutions
> - `/admin/agents/<nom>/invocations/<id>` - chaîne de pensée tour par tour, chaque tool appelé, le coût détaillé
>
> ⏰ **Délai du trigger manuel** : ~5 secondes *(le worker Render lit la queue toutes les 5 s - pas instantané mais suffisant pour un bouton dashboard).*
>
> 🔍 **Pour tester** :
> 1. `pnpm dev` dans ton projet web
> 2. Connecte-toi à l'espace admin
> 3. Va sur `/admin/agents`
>
> Tu peux ajouter d'autres agents avec `/add-agent` - ils apparaîtront automatiquement dans le dashboard sans rien à faire de plus.

Si certains fichiers étaient déjà en place (re-run idempotent), simplement dire :

> Le dashboard était déjà installé - j'ai vérifié que tout est cohérent, rien à faire.

---

## Notes pour l'agent (toi, Claude)

- **Convention i18n** : le dashboard `/admin/agents` et toutes ses sous-pages **restent en français** quelle que soit la locale du projet. Pas d'extraction de chaînes vers `messages/`, pas de `useTranslations()`. Surface 1-user (admin/owner), volume de chaînes élevé, ROI traduction quasi nul - même convention que `/admin/users` et les pages juridiques. Si l'utilisateur veut absolument traduire, qu'il le fasse manuellement après coup.
- **Idempotence** : la SKILL peut être lancée plusieurs fois sans casser quoi que ce soit. Re-run = no-op si tout est déjà en place.
- **Pas de pages spécifiques par agent** : le dashboard est générique, il liste tous les agents trouvés en DB et adapte ses vues. Quand l'user ajoute un nouvel agent via `/add-agent`, il apparaît automatiquement (pas besoin de re-installer le dashboard).
- **Customisation** : si l'user veut des KPIs métier spécifiques à son agent (ex: "nombre d'emails répondus par mon agent ce mois"), c'est à toi de l'ajouter ad-hoc dans `apps/web/src/app/admin/agents/[name]/page.tsx` à sa demande. Le boilerplate est généraliste.
- **Auth requise** : toutes les pages font `redirect("/admin/signin")` si `await isAdmin()` retourne `false`. Le router tRPC utilise `adminProcedure`. Pas d'accès non-admin possible.
