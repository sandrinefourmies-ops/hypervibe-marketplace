<!--
  Plugin Hypervibe
  Licensed to: sandrine.fourmies@gmail.com
  License:     HV-2A19-B3CB
  Version:     2.3.1
  Downloaded:  2026-06-26T09:31:29.614Z
  Reselling, redistributing or sharing this file outside of your personal use is forbidden.
-->
---
name: add-role
description: "Ajoute un système de rôles utilisateurs (member, editor, moderator…) au projet. Crée la mécanique (helpers hasRole/getRoles, colonne roles[] sur la table users, page admin de gestion). Prérequis : /add-auth en mode users. Si l'auth admin manque, la skill la pose en amont automatiquement pour protéger la page d'administration."
argument-hint: "[liste,des,rôles]"
---

# Add Role : Orchestrator

Orchestrateur léger pour le système de rôles utilisateurs. Détecte l'état actuel via le marker `// hypervibe:roles <list>` en haut de `src/lib/roles.ts`, propose un menu contextuel selon ce qui est déjà installé, et délègue au script `setup-role.mjs` pour les fresh installs. Pour les UPGRADES (ajouter / supprimer / renommer un rôle), Claude pilote l'édition contextuelle de `schema.ts` + `roles.ts` lui-même.

## Communication de progression

Au démarrage, affiche une checklist en langage naturel. Pendant l'exécution, annonce avec `↳ …` puis marque `✅`. **Jamais** "Step N" / "Étape N" interne dans les messages utilisateur. **Jamais** les noms de skills internes préfixées `_` : décris en langage simple ("je sauvegarde tes clés", "je mets à jour la config du projet", etc.).

## Public non-tech : règles de langage

Zéro jargon gratuit. Si un terme technique apparaît (enum, JWT, callback), l'expliquer une fois en passant. Pas de commandes à taper, choix en langage naturel.

---

## Step 0 : Détecter l'état actuel et menu contextuel

Lis le marker dans `src/lib/roles.ts` :

```bash
if [ -f "<WEB_DIR>/src/lib/roles.ts" ]; then
  grep -E "^// hypervibe:roles" "<WEB_DIR>/src/lib/roles.ts" | head -1
fi
```

Parse :
- Pas de fichier → `existing_roles = []` (fresh install)
- `// hypervibe:roles member, editor, moderator` → `["member", "editor", "moderator"]`

### Cas `[]` → fresh install

Pas de menu. Saute au **Step 1**.

### Cas non vide → menu

> ## 🎭 Tes rôles utilisateurs sont déjà en place
> Rôles actuels : `member, editor, moderator` (exemple)
> 1. **Ajouter un nouveau rôle**
> 2. **Supprimer un rôle** (avec réassignation des utilisateurs qui l'ont)
> 3. **Renommer un rôle**
> 4. **Changer le rôle par défaut des nouveaux inscrits**
> 5. **Régénérer la page d'administration** `/admin/users`
> 6. **Tout refaire à zéro** (destructif)
> 7. **Autre chose**

| Choix | Action |
|---|---|
| 1 | Section UPGRADE : Cas A (ajout d'un rôle). |
| 2 | Section UPGRADE : Cas B (suppression + réassignation). |
| 3 | Section UPGRADE : Cas C (renommage). |
| 4 | Section UPGRADE : Cas D (changement du défaut). |
| 5 | Récupérer la liste actuelle depuis `roles.ts`, ré-écrire la page depuis le template `role/pages/users-page.tsx`. |
| 6 | Lister les fichiers / migrations à supprimer manuellement (roles.ts, admin-users router, page admin, colonne roles dans le schema, type pgEnum) puis demander de relancer. Refuser de le faire automatiquement. |
| 7 | Demander précisions. |

---

## Step 1 : Prérequis (fresh install uniquement)

1. **Detect project root** : invoke `_detect-project-root` → `WEB_DIR`, `IS_MONOREPO`, `PROJECT_NAME`, `IS_NEXTJS`. Abort si pas Next.js.

2. **DB requise** : invoke `_check-deps db`. Si `db_ok = false`, propose `/add-db` puis re-check.

3. **Auth users requise** : lis `src/server/auth.ts` et cherche le marker `// hypervibe:auth-modes`.
   - Absent ou ne contient pas `users` → propose `/add-auth` (mode users) à l'utilisateur. Une fois lancé, reviens sur `/add-role`.

4. **Auth admin requise pour la page d'administration** : lis le même marker.
   - Si `admin` est absent : annonce à l'utilisateur que tu vas d'abord ajouter le login admin pour protéger la page de gestion (NE PAS demander confirmation, c'est le flux normal). Lance `/add-auth` en mode admin (orchestration). Une fois terminé, reviens automatiquement sur `/add-role` sans rien demander.
   - Si l'utilisateur a explicitement refusé l'auth admin (ex : "non, je gérerai sans page admin") : passe `createAdminPage = false` au script.

---

## Step 2 : Discovery (3 questions)

### Q1 : Quels rôles voulez-vous mettre en place ?

Propose une suggestion par défaut **adaptée au projet** en relisant le `CLAUDE.md` et/ou le `cahier-des-charges.md` si présents :

- Projet de **contenu / blog / éditorial** → `lecteur, contributeur, moderateur`
- **Marketplace** → `acheteur, vendeur, moderateur`
- **SaaS payant** (Stripe détecté) → `free, pro, enterprise`
- **Support / helpdesk** → `client, agent, superviseur`
- **Communauté / forum** → `membre, contributeur, moderateur`
- **Défaut générique** → `membre, editeur, moderateur`

Présente la suggestion via `askUserQuestion` :

> Quels rôles veux-tu pour tes utilisateurs ?
> - Accepter la suggestion : `membre, editeur, moderateur`
> - Personnaliser (tu donnes ta liste en langage libre)

Si personnalisation, demande la liste en français. Normalise :
- Lowercase + kebab-case ASCII pour le stockage (`éditeur` → `editeur`)
- Conserver le libellé original (avec majuscules, accents) pour `ROLE_LABELS` qui sert à l'UI

**Garde-fous (obligatoire, refus explicite)** :
- Si l'utilisateur propose `admin`, `administrator`, `root`, `superuser`, `superadmin`, refuse fermement :

> Le nom `admin` est réservé au login admin global de ton app (celui qui gère l'ensemble du site, configuré par /add-auth). Pour un rôle DB équivalent en pouvoir, utilise `moderateur`, `manager`, ou `superviseur`. Quel nom tu préfères pour ce rôle ?

- Le script `setup-role.mjs` re-valide côté code et refuse aussi. Ne pas contourner.

### Q2 : Quel est le rôle par défaut quand quelqu'un s'inscrit ?

Suggestion par défaut : le premier rôle de la liste (le plus restreint). Présente via `askUserQuestion` ou conversation libre.

### Q3 : Migration des utilisateurs existants (skip si DB vide)

Lance un petit check : `psql` via Drizzle ou un script tsx jetable pour compter les rows dans `user` :

```bash
cd <WEB_DIR>
npx tsx -e "import { db } from '~/server/db'; import { users } from '~/server/db/schema'; const c = await db.select().from(users); console.log(c.length);"
```

Si 0 → skip Q3, `backfillRole = defaultRole`.

Sinon, demande :

> J'ai détecté N utilisateurs déjà inscrits. Quel rôle veux-tu leur attribuer ?
> - Le rôle par défaut (`<defaultRole>`)
> - Un autre rôle de la liste
> - Discuter au cas par cas (rare, manuel via admin page après l'install)

---

## Step 3 : Lancer le script

Construis le fichier de config et lance `setup-role.mjs` :

```bash
cd <WEB_DIR>
CONFIG="${TMPDIR:-/tmp}/add-role-config-$(date +%s).json"
cat > "$CONFIG" <<'EOF'
{
  "webDir": "<WEB_DIR>",
  "roles": ["membre", "editeur", "moderateur"],
  "roleLabels": {
    "membre": "Membre",
    "editeur": "Éditeur",
    "moderateur": "Modérateur"
  },
  "defaultRole": "membre",
  "backfillRole": "membre",
  "createAdminPage": true
}
EOF
node "${CLAUDE_SKILL_DIR}/../../scripts/setup-role.mjs" --config "$CONFIG"
rm -f "$CONFIG"
```

Annonce à l'utilisateur :

> ↳ Je crée le système de rôles : enum en base, colonne roles[] sur la table user, helpers, page admin si tu l'as voulue.

Le script affiche son propre `▸ <étape>` au fil de l'eau ; relaie en langage naturel sans citer les noms internes. Exemples :

- `▸ Patching src/server/db/schema.ts` → `↳ J'ajoute le nouveau type "rôle" en base de données.`
- `▸ Pushing schema with drizzle-kit` → `↳ J'applique le changement sur ta base.`
- `▸ Backfilling existing users with role "membre"` → `↳ J'attribue le rôle "membre" à tes utilisateurs existants.`
- `▸ Writing src/lib/roles.ts` → `↳ Je pose les helpers de vérification de rôle dans le projet.`
- `▸ Patching src/server/auth.ts (expose roles in JWT + session)` → `↳ Je branche les rôles au système de connexion, pour qu'ils soient disponibles partout dans ton app.`
- `▸ Writing src/app/admin/(protected)/users/page.tsx` → `↳ Je crée la page de gestion des utilisateurs dans ton admin.`
- `▸ Running pnpm tsc --noEmit` → `↳ Je vérifie que tout compile correctement.`

À la fin, le script imprime un JSON (dernière ligne stdout). Parse-le pour confirmer le succès :

```json
{"success":true,"roles":["membre","editeur","moderateur"],"defaultRole":"membre","backfillRole":"membre","adminPage":true}
```

### Si le script échoue

1. Lis `❌ Failed at: <step>` dans le handoff banner.
2. Mappe sur la fonction du script (1:1, même nom).
3. Diagnostique selon l'erreur (voir cas courants ci-dessous).
4. Ne re-run pas aveuglément : résous d'abord la cause.

**Cas courants** :
- `preflight` failed → souvent `src/lib/roles.ts` existe déjà (re-config) ou un prérequis manquant signalé clairement dans le message.
- `patchSchema` failed → schéma a une forme inattendue. Inspecte et patche à la main.
- `pushSchema` failed → DB inaccessible ou `drizzle-kit` plante. Vérifier `DATABASE_URL`, relancer.
- `patchAuthTs` failed → l'auth.ts du projet a été manuellement modifié et ne match plus le pattern. Patche les callbacks à la main en t'inspirant des `replace()` du script.

---

## Step 4 : Communication post-script

### CLAUDE.md update

Invoke `_update-claude-md` avec deux entrées dans la section `conventions` :

```
- Rôles utilisateurs : <list>. Défaut nouveaux inscrits : <default>. Helpers `hasRole(session, [...])` et `getRoles(session)` dans `~/lib/roles`. Le rôle `admin` est RÉSERVÉ à l'admin credentials (env var, jamais en DB) : ne jamais l'ajouter à l'enum.
- Pour gater une procédure tRPC par rôle : utiliser `protectedProcedure` puis vérifier `hasRole(ctx.session, [...])` au début, sinon `throw new TRPCError({ code: "UNAUTHORIZED" })`. Pour gater une page server-component : check `hasRole(await auth(), [...])`, sinon `redirect("/")`.
```

### Patch sidebar admin (si le script a warn dessus)

Si le handoff banner contient un warning `Sidebar at <path> doesn't link to /admin/users` ou `No admin sidebar file found`, ouvre le fichier de sidebar du projet (cherche `admin-sidebar`, `sidebar`, ou la barre nav dans le layout admin/(protected)) et ajoute manuellement un lien :

```tsx
<Link href="/admin/users">Utilisateurs</Link>
```

avec le style cohérent (regarde les autres liens de la sidebar pour copier le pattern Tailwind).

### Récap final à l'utilisateur

Affiche un récap clair, sans jargon :

> 🎉 **Système de rôles posé.**
>
> **Rôles disponibles** : `<list>`. Les nouveaux inscrits reçoivent le rôle `<default>` par défaut. Tes utilisateurs existants ont été mis sur `<backfillRole>`.
>
> **Pour gérer les rôles** : connecte-toi en admin et va sur **`/admin/users`**. Tu y trouves la liste de tous tes comptes avec un dropdown pour changer leur rôle. Coche "Mode multi-rôle" si un user doit en avoir plusieurs.
>
> **Pour protéger une page par rôle** : dis-moi simplement *"protège la page X pour les modérateurs uniquement"* et je m'en occupe.
>
> **Pour ajouter / supprimer / renommer un rôle plus tard** : relance `/add-role` et choisis dans le menu.

---

## Section UPGRADE : Modifier les rôles existants (Claude pilote, pas de script)

Pas de script : le risque de corrompre `roles.ts` + `schema.ts` + les références dans le code est trop élevé. Claude lit l'existant, applique les changements à la main, et vérifie `pnpm tsc --noEmit` à la fin.

### Cas A : Ajouter un nouveau rôle

1. Demander le nom du nouveau rôle. Valider (kebab-case ASCII, pas `admin`/synonymes).
2. Demander le libellé d'affichage en français.
3. **Patch `src/server/db/schema.ts`** : ajouter la valeur à `userRoleEnum`. Postgres : ajouter une valeur à un enum existant requiert `ALTER TYPE user_role ADD VALUE 'nouveau';`. Exécute via tsx :
   ```ts
   import { sql } from "drizzle-orm";
   import { db } from "~/server/db";
   await db.execute(sql\`ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'nouveau'\`);
   ```
4. **Patch `src/lib/roles.ts`** : ajouter le rôle à `ROLES` (tuple as const) et à `ROLE_LABELS`. Mettre à jour le marker `// hypervibe:roles ...`.
5. **CLAUDE.md** : invoke `_update-claude-md` pour mettre à jour la ligne `Rôles utilisateurs :` avec la nouvelle liste.
6. `pnpm tsc --noEmit` + récap à l'utilisateur.

### Cas B : Supprimer un rôle (destructif, réassignation forcée)

1. Demander quel rôle supprimer. Empêcher la suppression de `defaultRole` (sauf si l'utilisateur en choisit un nouveau dans la foulée).
2. Compter les users qui ont ce rôle. Demander vers quel rôle les réassigner (proposer le rôle par défaut).
3. **UPDATE les users** : retirer le rôle de leur array, ajouter le rôle de remplacement si nécessaire. Via tsx :
   ```ts
   await db.execute(sql\`
     UPDATE "user"
     SET roles = array_remove(roles, 'supprime')
     WHERE 'supprime' = ANY(roles);
   \`);
   // Si réassignation nécessaire (users qui n'avaient QUE ce rôle) :
   await db.execute(sql\`
     UPDATE "user"
     SET roles = array_append(roles, 'replacement')
     WHERE cardinality(roles) = 0;
   \`);
   ```
4. **Postgres limitation** : un enum Postgres ne peut **pas** retirer une valeur sans recréer l'enum complet. Deux options :
   - Recréer l'enum (complexe, downtime sur cette colonne).
   - Garder la valeur dans l'enum mais la retirer de `ROLES` côté code. La valeur Postgres reste mais aucun code ne la sélectionne.

   **Recommandation** : option 2 (garder la valeur Postgres orphelin). Documenter dans CLAUDE.md.
5. **Patch `src/lib/roles.ts`** : retirer de `ROLES` et `ROLE_LABELS`. Mettre à jour le marker.
6. **Patch toutes les références au rôle supprimé dans le code** (`hasRole(_, ["supprime"])` etc.). Grep et corriger.
7. `pnpm tsc --noEmit` + récap.

### Cas C : Renommer un rôle

1. Demander ancien nom → nouveau nom.
2. **Postgres** : `ALTER TYPE user_role RENAME VALUE 'ancien' TO 'nouveau';`. Via tsx.
3. **Patch `src/lib/roles.ts`** : tuple + labels + marker.
4. **Patch toutes les références dans le code** : `hasRole(_, ["ancien"])`, etc. Grep et corriger.
5. CLAUDE.md + tsc check + récap.

### Cas D : Changer le rôle par défaut des nouveaux inscrits

1. Demander le nouveau défaut (parmi la liste actuelle).
2. **Patch `src/lib/roles.ts`** : `DEFAULT_ROLE`.
3. **Patch `src/server/api/routers/auth.ts`** : la procédure signup utilise `roles: ["<old>"]`. Remplace par `roles: ["<new>"]`.
4. **Patch `src/server/db/schema.ts`** : si la colonne `roles` a un `.default(sql\`'{<old>}'::user_role[]\`)`, change-le. Optionnel : `pnpm db:push` pour que le défaut Postgres soit à jour aussi.
5. CLAUDE.md + tsc check + récap.

---

## Important rules

- **Convention i18n** : la page `/admin/users` (et toutes les pages d'admin générées par cette skill) **reste en français** quelle que soit la locale du projet. Pas d'extraction de chaînes vers `messages/`, pas d'usage de `useTranslations()`. Justification : surface 1-user (l'admin/owner), volume de chaînes élevé, ROI traduction quasi nul. Convention identique à `mentions-legales`, `cgv`, et autres pages d'admin du plugin. Si l'utilisateur insiste pour traduire son admin, fais-le manuellement sans toucher au template.
- **Tu fais, tu ne fais pas faire.** Tout passe par le script ou par tes propres édits. L'utilisateur ne tape jamais une commande.
- **Garde-fou anti-`admin`** est non négociable. Ne jamais accepter `admin` dans la liste de rôles, même si l'utilisateur insiste. Explique pourquoi et propose une alternative.
- **Idempotence** : si l'utilisateur relance `/add-role` après un succès, le marker existe → menu UPGRADE. Si le marker est partiel/cassé (cas `unknown`), demande comment procéder.
- **`pnpm tsc --noEmit`** à la fin de toute modification (script ou upgrade manuel). Si ça plante, diagnostique et fixe avant de finaliser.
- **Public non-tech** : tous les récaps, questions, et messages d'erreur sont en français simple, sans jargon non expliqué.
